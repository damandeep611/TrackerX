"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Box, ChevronLeft, MoreHorizontal, Palette, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { PageShell } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSandboxLogs, useSandboxOverview, useSetSandboxIcon } from "@/hooks/useSandbox";
import { IconBadge } from "@/components/ui/icon-badge";
import { isItemIconKey } from "@/lib/item-icons";
import { localDateKey } from "@/lib/duration";
import { stretchMarkers } from "@/lib/milestones";
import type { SandboxOverview } from "@/types/sandbox";
import { AppearanceDialog } from "../IconPicker";
import { MonthHoursCard } from "./MonthHoursCard";
import { DeleteSandboxDialog } from "./SandboxDialogs";
import { SandboxProgressCard } from "./SandboxProgressCard";
import { DaySessions, SessionHistory } from "./SessionList";

type SandboxTab = "overview" | "history";

/**
 * /dashboard/sandbox/[id]. Overview tab: progress with the log line, then the month calendar beside the picked day's sessions.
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
  const selectedDay = logs.some((l) => l.date === picked) ? picked : (logs[0]?.date ?? null);
  const [month, setMonth] = useState(insights.today.slice(0, 7));
  const [justLogged, setJustLogged] = useState(false);
  const washTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The new session shows everywhere: today on the calendar, first in the list.
  const onLogged = () => {
    const today = localDateKey();
    setPicked(today);
    setMonth(today.slice(0, 7));
    setJustLogged(true);
    clearTimeout(washTimer.current);
    washTimer.current = setTimeout(() => setJustLogged(false), 1900);
  };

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

  const markers = stretchMarkers(sandbox.targetHours, insights.totalMinutes, milestones);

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
      <PageShell className="tone-green lg:py-6">
        <Tabs value={tab} onValueChange={(v) => setTab(v as SandboxTab)} className="gap-4">
          <header className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="icon-sm" className="-ml-1.5 shrink-0" asChild>
              <Link href="/dashboard/sandbox" aria-label="Back to sandboxes">
                <ChevronLeft />
              </Link>
            </Button>
            <IconBadge icon={sandbox.icon} hints={[sandbox.name]} className="shadow-none max-sm:hidden" />
            <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight sm:text-[22px]" title={sandbox.name}>
              {sandbox.name}
            </h1>
            <TabsList aria-label="Sandbox views">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="history">
                History
                {logs.length > 0 && (
                  <span className="tabular font-normal text-muted-foreground max-sm:hidden">{logs.length}</span>
                )}
              </TabsTrigger>
            </TabsList>
            <SandboxMenu sandbox={sandbox} />
          </header>

          <TabsContent value="overview" className="grid gap-4">
            {logsQuery.isPending ? (
              <Skeleton className="h-72 rounded-2xl" />
            ) : (
              <SandboxProgressCard
                sandbox={sandbox}
                insights={insights}
                markers={markers}
                logs={logs}
                durationRef={durationRef}
                onLogged={onLogged}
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
                month={month}
                onMonth={setMonth}
              />
              {sessions(
                <DaySessions
                  sandboxId={sandbox.id}
                  logs={logs}
                  date={selectedDay}
                  today={insights.today}
                  onSeeAll={() => setTab("history")}
                  justLogged={justLogged}
                />
              )}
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
          className="tone-green"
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
