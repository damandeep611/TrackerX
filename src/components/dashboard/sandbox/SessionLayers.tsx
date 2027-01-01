"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "react-hot-toast";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSetMilestone } from "@/hooks/useSandbox";
import { errorText } from "@/lib/action-result";
import { formatDuration } from "@/lib/duration";
import { dayMonth } from "@/lib/forecast";
import { duration, ease } from "@/lib/motion";
import type { Layer, Stretch } from "@/lib/sandbox-stack";
import { cn } from "@/lib/utils";
import type { SandboxLog } from "@/types/sandbox";
import { MAX_ENTRY_MINUTES } from "@/types/skillDashboardTypes";
import { agoText } from "./QuickLog";
import type { SessionDraft } from "./SessionForm";

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

/**
 * One stretch as a stack: every session a layer as thick as its time, the newest on top,
 * and the one being entered as a dashed layer that can be pulled taller. The strip on the
 * right is the whole sandbox, stretch by stretch; a click opens one.
 */
export function SessionLayers({
  sandboxId,
  stretches,
  current,
  shown,
  onShow,
  layers,
  earlier,
  total,
  today,
  draft,
  onRemove,
}: {
  sandboxId: string;
  stretches: Stretch[];
  /** Where the next session lands. */
  current: number;
  shown: number;
  onShow: (index: number) => void;
  layers: Layer[];
  /** Minutes below the first layer, from sessions that aren't loaded. */
  earlier: number;
  total: number;
  today: string;
  draft: SessionDraft;
  onRemove: (log: SandboxLog) => void;
}) {
  const stretch = stretches[shown];
  const size = stretch.to - stretch.from;
  const pct = (minutes: number) => `${(minutes / size) * 100}%`;
  const inside = layers.filter((l) => l.to > stretch.from && l.from < stretch.to);
  const [pointed, setPointed] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const read = inside.find((l) => l.log.id === pointed) ?? inside.find((l) => l.log.id === selected);
  const pane = useRef<HTMLDivElement>(null);
  const room = stretch.to - total;
  const first = inside[0]?.log.date;
  const last = inside.at(-1)?.log.date;

  return (
    <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_6rem] overflow-hidden bg-card @4xl:grid-cols-[minmax(0,1fr)_7.5rem]">
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-4 text-[13px] text-muted-foreground @4xl:px-5">
          <StretchName key={stretch.to} sandboxId={sandboxId} stretch={stretch} />
          {read ? (
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate">
                <span className="text-foreground">{read.log.title ?? "Untitled session"}</span>, {dayMonth(read.log.date)},{" "}
                <span className="tabular">{formatDuration(read.log.minutes)}</span>
              </span>
              {read.log.id === selected && <Remove log={read.log} onRemove={onRemove} className="-mr-1.5" />}
            </span>
          ) : (
            <span className="truncate text-right">
              {first && last && (
                <>
                  {inside.length} {inside.length === 1 ? "session" : "sessions"}
                  <span className="@max-4xl:hidden">, {first === last ? dayMonth(first) : `${dayMonth(first)} to ${dayMonth(last)}`}</span>
                </>
              )}
            </span>
          )}
        </div>

        <div ref={pane} className="relative min-h-0 flex-1" onPointerLeave={() => setPointed(null)}>
          {inside.length === 0 && earlier <= stretch.from && shown !== current && (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-[13px] text-muted-foreground">Nothing here yet.</p>
          )}
          {earlier > stretch.from && (
            <div
              className="absolute inset-x-0 bottom-0 flex items-center overflow-hidden bg-(--c)/15 px-4 text-[13px] text-muted-foreground @4xl:px-5"
              style={{ height: `calc(${pct(Math.min(earlier, stretch.to) - stretch.from)} - 2px)` }}
            >
              Older sessions
            </div>
          )}
          <ul key={stretch.to} aria-label={`Sessions, ${stretch.name}`}>
            <AnimatePresence initial={false}>
              {inside.map((l, i) => (
                <LayerItem
                  key={l.log.key ?? l.log.id}
                  layer={l}
                  order={i}
                  bottom={pct(Math.max(l.from, stretch.from) - stretch.from)}
                  height={`calc(${pct(Math.min(l.to, stretch.to) - Math.max(l.from, stretch.from))} - 2px)`}
                  today={today}
                  dim={read !== undefined && read.log.title !== l.log.title}
                  selected={l.log.id === selected}
                  onPoint={() => setPointed(l.log.id)}
                  onSelect={() => setSelected((s) => (s === l.log.id ? null : l.log.id))}
                  onRemove={onRemove}
                />
              ))}
            </AnimatePresence>
          </ul>
          {shown === current && (
            <NextLayer
              draft={draft}
              bottom={pct(total - stretch.from)}
              height={`calc(${pct(Math.min(draft.length, MAX_ENTRY_MINUTES, room))} - 2px)`}
              minutesPerPixel={() => size / Math.max(pane.current?.clientHeight ?? 1, 1)}
            />
          )}
        </div>
      </div>

      <nav aria-label="Stretches" className="custom-scrollbar flex flex-col-reverse justify-start overflow-y-auto border-l border-border bg-background">
        {stretches.map((s, i) => (
          <button
            key={s.to}
            type="button"
            aria-current={i === shown ? "true" : undefined}
            aria-label={`${s.name}, ${s.from / 60} to ${s.to / 60}h`}
            title={s.name}
            onClick={() => onShow(i)}
            className={cn(
              "relative flex min-h-9 flex-1 items-center overflow-hidden border-t border-border px-3 text-left text-xs transition-colors outline-none last:border-t-0 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset @4xl:px-3.5 @4xl:text-[13px]",
              i === shown ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span
              aria-hidden
              className="absolute inset-0 origin-bottom bg-(--c)/15 transition-transform duration-700 ease-[var(--ease-out-soft)]"
              style={{ transform: `scaleY(${clamp((total - s.from) / (s.to - s.from), 0, 1)})` }}
            />
            {i === shown && (
              <motion.span
                layoutId={`stretch-${sandboxId}`}
                aria-hidden
                className="absolute inset-y-0 left-0 w-[3px] bg-(--c)"
                transition={{ duration: duration.base, ease: ease.out }}
              />
            )}
            <span className="relative truncate">{s.label ?? (s.beyond ? "Past it" : `${s.hourMark}h`)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function LayerItem({
  layer: { log },
  order,
  bottom,
  height,
  today,
  dim,
  selected,
  onPoint,
  onSelect,
  onRemove,
}: {
  layer: Layer;
  order: number;
  bottom: string;
  height: string;
  today: string;
  dim: boolean;
  selected: boolean;
  onPoint: () => void;
  onSelect: () => void;
  onRemove: (log: SandboxLog) => void;
}) {
  // One that was just logged drops in; the rest grow when the stretch opens.
  const fresh = log.key !== undefined || log.id.startsWith("temp-");
  return (
    <motion.li
      data-layer
      initial={{ y: -140, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: duration.slow, ease: ease.out }}
      onPointerEnter={(e) => e.pointerType !== "touch" && onPoint()}
      // Its own height decides if there is room for the text.
      className={cn(
        "group/layer absolute inset-x-0 overflow-hidden transition-[bottom,height] duration-500 ease-[var(--ease-out-soft)] [container-type:size]",
        !fresh && "bar-in"
      )}
      style={{ bottom, height, "--at": `${Math.min(order * 0.03, 0.6)}s` } as CSSProperties}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${log.title ?? "Untitled session"}, ${agoText(log.date, today)}, ${formatDuration(log.minutes)}`}
        onClick={onSelect}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && onPoint()}
        className={cn(
          "flex h-full w-full items-center gap-3.5 px-4 text-left text-[13px] transition-[background-color,opacity] duration-200 outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset @4xl:px-5",
          order % 2 ? "bg-[color-mix(in_oklab,var(--c)_27%,var(--card))]" : "bg-[color-mix(in_oklab,var(--c)_35%,var(--card))]",
          selected && "bg-[color-mix(in_oklab,var(--c)_50%,var(--card))]",
          dim && "opacity-40"
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-3.5 leading-none [@container_(max-height:15px)]:hidden">
          <span className={cn("min-w-0 flex-1 truncate leading-4", log.title ? "text-foreground" : "text-foreground/60")}>{log.title ?? "Untitled session"}</span>
          <span className="shrink-0 text-xs text-foreground/60 max-sm:hidden">{agoText(log.date, today)}</span>
          <span className="tabular shrink-0 text-foreground transition-transform duration-200 pointer-fine:group-hover/layer:[@container_(min-height:28px)]:-translate-x-8">
            {formatDuration(log.minutes)}
          </span>
        </span>
      </button>
      <Remove
        log={log}
        onRemove={onRemove}
        className="absolute top-1/2 right-2.5 hidden -translate-y-1/2 opacity-0 transition-opacity group-hover/layer:opacity-100 focus-visible:opacity-100 disabled:opacity-0 pointer-fine:[@container_(min-height:28px)]:flex"
      />
    </motion.li>
  );
}

function Remove({ log, onRemove, className }: { log: SandboxLog; onRemove: (log: SandboxLog) => void; className?: string }) {
  return (
    <Button
      size="icon-xs"
      variant="destructive-ghost"
      className={className}
      disabled={log.id.startsWith("temp-")}
      onClick={() => onRemove(log)}
      aria-label={`Delete ${log.title ?? "untitled session"}, ${formatDuration(log.minutes)}`}
    >
      <Trash2 />
    </Button>
  );
}

const STRIPES = "repeating-linear-gradient(115deg, color-mix(in oklab, var(--c) 16%, transparent) 0 5px, transparent 5px 11px)";

/** The session being entered. Pull it (or use the arrow keys) to change how long it is. */
function NextLayer({
  draft,
  bottom,
  height,
  minutesPerPixel,
}: {
  draft: SessionDraft;
  bottom: string;
  height: string;
  minutesPerPixel: () => number;
}) {
  const [pulling, setPulling] = useState(false);
  const from = useRef({ y: 0, minutes: 0 });
  const set = (minutes: number) => draft.pick(clamp(Math.round(minutes / 5) * 5, 5, MAX_ENTRY_MINUTES));
  const stop = () => setPulling(false);
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Length of the next session"
      aria-orientation="vertical"
      aria-valuemin={5}
      aria-valuemax={MAX_ENTRY_MINUTES}
      aria-valuenow={Math.min(draft.length, MAX_ENTRY_MINUTES)}
      aria-valuetext={formatDuration(draft.length)}
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { y: e.clientY, minutes: Math.min(draft.length, MAX_ENTRY_MINUTES) };
        setPulling(true);
      }}
      onPointerMove={(e) => pulling && set(from.current.minutes + (from.current.y - e.clientY) * minutesPerPixel())}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={(e: KeyboardEvent) => {
        const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key];
        if (!by) return;
        e.preventDefault();
        set(draft.length + by);
      }}
      className={cn(
        "group/next absolute inset-x-0 flex min-h-5 cursor-ns-resize touch-none items-center gap-3.5 overflow-hidden border border-dashed border-(--c)/80 px-4 text-[13px] leading-none text-foreground outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset @4xl:px-5",
        !pulling && "transition-[bottom,height] duration-300 ease-[var(--ease-out-soft)]"
      )}
      style={{ bottom, height, backgroundImage: STRIPES }}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-[3px] left-1/2 h-[3px] w-10 -translate-x-1/2 rounded-full bg-(--c) transition-[width] duration-200 group-hover/next:w-16",
          pulling && "w-16"
        )}
      />
      <span className="min-w-0 flex-1 truncate leading-4">{draft.title ?? "Your next session"}</span>
      <span className="tabular shrink-0">{formatDuration(draft.length)}</span>
    </div>
  );
}

/** The open stretch's name. Click to rename it in place: Enter saves, Esc cancels, empty clears. */
function StretchName({ sandboxId, stretch }: { sandboxId: string; stretch: Stretch }) {
  const [text, setText] = useState<string | null>(null);
  const setMilestone = useSetMilestone(sandboxId);
  const hours = (
    <span className="tabular shrink-0 text-xs text-muted-foreground">
      {stretch.from / 60} to {stretch.to / 60}h
    </span>
  );

  if (!stretch.nameable) {
    return (
      <span className="flex shrink-0 items-baseline gap-2">
        {stretch.beyond && <span className="font-semibold text-foreground">{stretch.name}</span>}
        {hours}
      </span>
    );
  }
  if (text !== null) {
    const save = () => {
      const label = text.trim() || null;
      setText(null);
      if (label === stretch.label) return;
      setMilestone.mutate({ hourMark: stretch.hourMark, label }, { onError: (e) => toast.error(errorText(e, "Couldn't save the name")) });
    };
    return (
      <input
        autoFocus
        value={text}
        maxLength={60}
        placeholder="Name this stretch"
        aria-label={`Name of the stretch to ${stretch.hourMark}h`}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setText(null);
        }}
        className="-ml-2 h-8 w-44 min-w-0 rounded-lg bg-surface-3 px-2 text-[13px] text-foreground outline-none focus:ring-1 focus:ring-border-strong"
      />
    );
  }
  return (
    <span className="flex min-w-0 shrink-0 items-baseline gap-2 @max-4xl:max-w-[60%]">
      <button
        type="button"
        onClick={() => setText(stretch.label ?? "")}
        aria-label={stretch.label ? `Rename ${stretch.label}` : `Name the stretch to ${stretch.hourMark}h`}
        className={cn(
          "group/name -ml-2 inline-flex h-8 max-w-64 min-w-0 items-center gap-1.5 rounded-lg px-2 transition-colors outline-none hover:bg-surface-3 focus-visible:ring-[3px] focus-visible:ring-ring",
          stretch.label ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"
        )}
      >
        <span className="truncate">{stretch.label ?? "Name this stretch"}</span>
        <Pencil className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/name:opacity-100 group-focus-visible/name:opacity-100" aria-hidden />
      </button>
      {hours}
    </span>
  );
}
