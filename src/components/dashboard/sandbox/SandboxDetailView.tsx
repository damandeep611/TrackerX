"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Box, ChevronLeft, MoreHorizontal, Palette, Timer, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, Well } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSandboxLogs, useSandboxOverview, useSetSandboxIcon } from "@/hooks/useSandbox";
import { IconBadge } from "@/components/ui/icon-badge";
import { isItemIconKey } from "@/lib/item-icons";
import { buildMarkers } from "@/lib/milestones";
import type { SandboxOverview } from "@/types/sandbox";
import { AppearanceDialog } from "../IconPicker";
import { MonthHoursCard } from "./MonthHoursCard";
import { QuickLogPanel } from "./QuickLog";
import { DeleteSandboxDialog } from "./SandboxDialogs";
import { SandboxProgressCard } from "./SandboxProgressCard";
import { DaySessions, SessionHistory } from "./SessionList";

type SandboxTab = "overview" | "history";

/**
 * /dashboard/sandbox/[id]. Overview tab: progress, quick log, recent sessions, month calendar.
 * History tab (`?tab=history`): every session by month.
 */
export default function SandboxDetailView({ sandboxId }: { sandboxId: string }) {
  const overview = useSandboxOverview(sandboxId);

  if (overview.data === null) {
    return (
      <PageShell>
        <EmptyState
          icon={<Box />}
          title="Sandbox not found"
          description="It may have been deleted."
          action={
            <Button variant="outline" asChild>
              <Link href="/dashboard/sandbox">Back to sandboxes</Link>
            </Button>
          }
        />
      </PageShell>
    );
  }
  if (!overview.data) {
    return (
      <PageShell>
        {overview.isError ? (
          <LoadError what="this sandbox" onRetry={() => overview.refetch()} />
        ) : (
          <Skeleton className="h-96 rounded-2xl" />
        )}
      </PageShell>
    );
  }
  return <Loaded overview={overview.data} />;
}

function Loaded({ overview }: { overview: SandboxOverview }) {
  const { sandbox, insights, milestones } = overview;
  const logsQuery = useSandboxLogs(sandbox.id);
  const logs = logsQuery.data ?? [];

  const durationRef = useRef<HTMLInputElement>(null);
  // The calendar's picked day; until one is picked, the latest day with a session.
  const [picked, setPicked] = useState<string | null>(null);
  const selectedDay = picked ?? logs[0]?.date ?? null;

  // The tab lives in the URL (?tab=history), changed through replaceState like the tracker.
  const tab: SandboxTab = useSearchParams().get("tab") === "history" ? "history" : "overview";
  const setTab = (next: SandboxTab) => {
    window.history.replaceState(null, "", next === "history" ? "?tab=history" : window.location.pathname);
    // The dashboard scrolls inside <main>, not the window.
    document.querySelector("main")?.scrollTo({ top: 0 });
  };

  // L jumps to the custom-duration field (unless you're typing somewhere), from either tab.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "l" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      e.preventDefault();
      if (!durationRef.current) {
        window.history.replaceState(null, "", window.location.pathname);
        requestAnimationFrame(() => durationRef.current?.focus());
      } else durationRef.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const markers = buildMarkers(sandbox.targetHours, insights.totalMinutes, milestones);

  const sessions = (list: ReactNode) =>
    logsQuery.isError ? (
      <LoadError what="sessions" onRetry={() => logsQuery.refetch()} />
    ) : logsQuery.isPending ? (
      <Skeleton className="h-60 rounded-2xl" />
    ) : (
      list
    );

  return (
    <TooltipProvider>
      <PageShell>
        <Tabs value={tab} onValueChange={(v) => setTab(v as SandboxTab)} className="gap-6">
          <PageHeader
            eyebrow={
              <Link
                href="/dashboard/sandbox"
                className="inline-flex items-center gap-0.5 rounded-sm hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
                Sandboxes
              </Link>
            }
            title={
              <span className="flex min-w-0 items-center gap-3">
                <IconBadge icon={sandbox.icon} hints={[sandbox.name]} size="lg" className="size-10" />
                <span className="truncate">{sandbox.name}</span>
              </span>
            }
            actions={
              <div className="flex items-center gap-2">
                <TabsList aria-label="Sandbox views">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="history">
                    History
                    {logs.length > 0 && (
                      <span className="tabular font-normal text-muted-foreground">{logs.length}</span>
                    )}
                  </TabsTrigger>
                </TabsList>
                <SandboxMenu sandbox={sandbox} />
              </div>
            }
          />

          <TabsContent value="overview" className="grid gap-4">
            {logsQuery.isPending ? (
              <Skeleton className="h-64 rounded-2xl" />
            ) : (
              <SandboxProgressCard
                sandboxId={sandbox.id}
                targetHours={sandbox.targetHours}
                insights={insights}
                markers={markers}
                logs={logs}
              />
            )}

            <div className="grid items-start gap-4 lg:grid-cols-2">
              <MonthHoursCard
                logs={logs}
                today={insights.today}
                createdAt={sandbox.createdAt}
                markers={markers}
                selected={selectedDay}
                onSelect={setPicked}
              />

              <div className="grid min-w-0 gap-4">
                {sessions(
                  <DaySessions
                    sandboxId={sandbox.id}
                    logs={logs}
                    date={selectedDay}
                    today={insights.today}
                    onSeeAll={() => setTab("history")}
                  />
                )}

                <Card>
                  <CardHeader>
                    <CardTitle>
                      <Timer />
                      Log a session
                    </CardTitle>
                  </CardHeader>
                  <Well>
                    {logsQuery.isPending ? (
                      <Skeleton className="h-32 rounded-lg" />
                    ) : (
                      <QuickLogPanel
                        sandboxId={sandbox.id}
                        sandboxName={sandbox.name}
                        lastTitle={logs.find((l) => l.title)?.title ?? null}
                        durationRef={durationRef}
                      />
                    )}
                  </Well>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="history">
            {sessions(<SessionHistory sandboxId={sandbox.id} logs={logs} today={insights.today} />)}
          </TabsContent>
        </Tabs>
      </PageShell>
    </TooltipProvider>
  );
}

function SandboxMenu({ sandbox }: { sandbox: { id: string; name: string; icon: string | null } }) {
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const setIcon = useSetSandboxIcon(sandbox.id);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Sandbox options">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Palette />
            Change icon
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
            <Trash2 />
            Delete sandbox
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {editing && (
        <AppearanceDialog
          onOpenChange={setEditing}
          title={`${sandbox.name}: icon`}
          initialIcon={isItemIconKey(sandbox.icon) ? sandbox.icon : "terminal"}
          onSave={async ({ icon }) => {
            try {
              await setIcon.mutateAsync(icon);
            } catch (e) {
              toast.error(e instanceof Error && e.message ? e.message : "Couldn't save the icon");
              throw e;
            }
          }}
        />
      )}
      <DeleteSandboxDialog
        sandbox={sandbox}
        open={confirm}
        onOpenChange={setConfirm}
        redirectTo="/dashboard/sandbox"
      />
    </>
  );
}

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <EmptyState
      compact
      icon={<AlertCircle />}
      title={`Couldn't load ${what}`}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  );
}
