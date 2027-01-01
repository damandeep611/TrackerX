"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import Link from "next/link";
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
import { IconBadge } from "@/components/ui/icon-badge";
import { RollingText } from "@/components/ui/metric";
import { PageShell } from "@/components/ui/page";
import { useSandboxColor, useSandboxLogs, useSandboxOverview, useSetSandboxIcon } from "@/hooks/useSandbox";
import { formatDuration } from "@/lib/duration";
import { recentPace } from "@/lib/forecast";
import { daysBetween, formatHours } from "@/lib/insights";
import { isItemIconKey } from "@/lib/item-icons";
import { currentStretch, dateAtPace, sandboxStretches, sessionLayers, stretchGoal } from "@/lib/sandbox-stack";
import type { SandboxLog, SandboxOverview } from "@/types/sandbox";
import { AppearanceDialog } from "../IconPicker";
import { useSessions } from "./QuickLog";
import { DeleteSandboxDialog } from "./SandboxDialogs";
import { SandboxSkeleton } from "./SandboxSkeletons";
import { SessionForm, useSessionDraft } from "./SessionForm";
import { SessionLayers } from "./SessionLayers";

/**
 * /dashboard/sandbox/[id]: on the left how long the stretch still takes and one field to
 * log a session, on the right every session as a layer of the stretch it belongs to.
 */
export default function SandboxDetailView({ sandboxId }: { sandboxId: string }) {
  const overview = useSandboxOverview(sandboxId);
  const logs = useSandboxLogs(sandboxId);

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
  if (overview.data && logs.data) return <Loaded overview={overview.data} logs={logs.data} />;
  if (!overview.isError && !logs.isError) return <SandboxSkeleton />;
  return (
    <PageShell>
      <EmptyState
        compact
        icon={<AlertCircle />}
        title="Couldn't load this sandbox"
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (overview.isError) overview.refetch();
              if (logs.isError) logs.refetch();
            }}
          >
            Try again
          </Button>
        }
      />
    </PageShell>
  );
}

function Loaded({ overview, logs }: { overview: SandboxOverview; logs: SandboxLog[] }) {
  const { sandbox, insights, milestones } = overview;
  const { today, totalMinutes: total } = insights;
  const color = useSandboxColor(sandbox.id);
  const { submit, remove } = useSessions(sandbox.id, sandbox.name);
  const draft = useSessionDraft(logs.find((l) => l.title)?.title ?? null);
  const input = useRef<HTMLInputElement>(null);

  const stretches = sandboxStretches(sandbox.targetHours, total, milestones);
  const current = currentStretch(stretches, total);
  const now = stretches[current];
  // Until one is picked: where the next session lands, or the last stretch of a sandbox that just reached its target.
  const [picked, setPicked] = useState<number | null>(null);
  const start = now.beyond && total === now.from && total > 0 ? current - 1 : current;
  const shown = Math.min(picked ?? start, stretches.length - 1);

  const byDay = new Map<string, number>();
  for (const l of logs) byDay.set(l.date, (byDay.get(l.date) ?? 0) + l.minutes);
  const when = dateAtPace(now.to - total, recentPace(byDay, today).weeklyMinutes, today);
  const week = logs.reduce((sum, l) => (daysBetween(l.date, today) < 7 ? sum + l.minutes : sum), 0);

  // L jumps to the field, unless you're typing somewhere.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== "l" || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const log = () => {
    submit(draft.length, draft.title);
    draft.clear();
    setPicked(null);
  };

  return (
    <div className="@container h-full" style={{ "--c": color } as CSSProperties}>
      <div className="grid @4xl:h-full @4xl:min-h-[38rem] @4xl:grid-cols-[minmax(22rem,26.5rem)_minmax(0,1fr)] @4xl:grid-rows-[minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col justify-between gap-8 border-border p-4 sm:px-7 sm:pt-5 sm:pb-6 @4xl:border-r">
          <header className="flex items-center gap-2.5">
            <Button variant="ghost" size="icon-sm" className="-ml-1.5 shrink-0" asChild>
              <Link href="/dashboard/sandbox" aria-label="Back to sandboxes">
                <ChevronLeft />
              </Link>
            </Button>
            <IconBadge icon={sandbox.icon} hints={[sandbox.name]} color={color} size="sm" />
            <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground" title={sandbox.name}>
              {sandbox.name}
            </h1>
            <SandboxMenu sandbox={sandbox} />
          </header>

          <div>
            <p className="text-[clamp(2.75rem,4.4vw,3.75rem)] leading-[1.1] text-foreground">
              <RollingText value={now.beyond ? formatHours(total) : formatDuration(now.to - total)} className="tabular tracking-[-0.06em]!" />
            </p>
            <p className="mt-1 text-base text-muted-foreground">
              {now.beyond ? (
                "in all. Target reached."
              ) : (
                <>
                  to {stretchGoal(now, sandbox.targetHours)}
                  {when && `, around ${when}`}
                </>
              )}
            </p>
            <div className="mt-8">
              <SessionForm logs={logs} draft={draft} inputRef={input} onLog={log} />
            </div>
          </div>

          <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
            <span>
              <RollingText value={formatHours(total)} className="tabular text-foreground" /> of {sandbox.targetHours.toLocaleString("en-US")}h
            </span>
            <span>
              <RollingText value={week > 0 ? formatDuration(week) : "Nothing"} className="tabular text-foreground" /> in 7 days
            </span>
          </p>
        </div>

        <div className="grid min-h-0 @max-4xl:h-[38rem] @max-4xl:border-t @max-4xl:border-border">
          <SessionLayers
            sandboxId={sandbox.id}
            stretches={stretches}
            current={current}
            shown={shown}
            onShow={(i) => setPicked(i === current ? null : i)}
            {...sessionLayers(logs, total)}
            total={total}
            today={today}
            draft={draft}
            onRemove={remove}
          />
        </div>
      </div>
    </div>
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
          <Button variant="ghost" size="icon-sm" aria-label="Sandbox options">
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
