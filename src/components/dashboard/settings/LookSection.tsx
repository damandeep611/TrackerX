"use client";

import type { KeyboardEvent, ReactNode } from "react";
import { Check, Palette, Play } from "lucide-react";
import { IconBadge } from "@/components/ui/icon-badge";
import { ACCENTS, FILLS } from "@/lib/appearance";
import { cn } from "@/lib/utils";
import type { SettingsPatch, UserSettings } from "@/types/settings";
import { Row, Section } from "./parts";
import { ThemeSwitcher } from "./ThemeSwitcher";

/** Theme, app color and fill style. The whole app follows a pick at once; the preview shows what isn't on this page. */
export function LookSection({
  settings,
  onChange,
}: {
  settings: Pick<UserSettings, "accent" | "fillStyle">;
  onChange: (patch: SettingsPatch) => void;
}) {
  return (
    <Section title="Look">
      <Row title="Theme" control={() => <ThemeSwitcher className="bg-surface-3 dark:bg-card" />} />
      <Row
        title="Color"
        text="Used across the whole app. Your skills keep their own colors."
        control={(id) => (
          <RadioGroup labelledBy={id} className="flex gap-2.5">
            {ACCENTS.map(({ key, label }) => (
              <Radio
                key={key}
                checked={settings.accent === key}
                onPick={() => onChange({ accent: key })}
                aria-label={label}
                title={label}
                // Gives the swatch its own color, whatever the app is using.
                data-accent={key}
                className="grid size-8 place-items-center rounded-full bg-brand text-brand-foreground ring-offset-2 ring-offset-surface-2 transition-transform hover:scale-105 active:scale-95 aria-checked:ring-2 aria-checked:ring-brand-fill"
              >
                {settings.accent === key && <Check className="size-4 animate-in duration-200 zoom-in-50" strokeWidth={2.6} aria-hidden />}
              </Radio>
            ))}
          </RadioGroup>
        )}
      />
      <Row title="Fill" text="How strong badges, buttons, switches and bars are.">
        {(id) => (
          <RadioGroup labelledBy={id} className="mt-3 grid grid-cols-2 gap-2.5">
            {FILLS.map(({ key, label }) => (
              <Radio
                key={key}
                checked={settings.fillStyle === key}
                onPick={() => onChange({ fillStyle: key })}
                data-fill={key}
                className="grid gap-3 rounded-xl border border-border bg-card p-3 text-left text-[13px] font-medium text-muted-foreground transition-colors hover:border-border-strong aria-checked:border-brand aria-checked:text-foreground"
              >
                <span className="flex items-center gap-2" aria-hidden>
                  <span className="tone-fill grid size-7 shrink-0 place-items-center rounded-full">
                    <Palette className="size-3.5" />
                  </span>
                  <span className="tone-fill flex h-7 items-center rounded-lg px-2.5 text-xs">Log</span>
                  <span className="ml-auto flex h-7 items-end gap-1">
                    {[45, 80, 60, 100].map((h) => (
                      <span key={h} className="tone-bar w-2 rounded-[3px]" style={{ height: `${h}%` }} />
                    ))}
                  </span>
                </span>
                {label}
              </Radio>
            ))}
          </RadioGroup>
        )}
      </Row>
      <Row title="Preview">
        <Preview />
      </Row>
    </Section>
  );
}

const STATES = [
  { label: "Done", className: "bg-success", ticks: 13 },
  { label: "In progress", className: "bg-brand", ticks: 8 },
  { label: "Planned", className: "bg-foreground/15", ticks: 10 },
  { label: "Past your window", className: "bg-warning", ticks: 5 },
];

/** A current task and a day's ticks as Today draws them. */
function Preview() {
  return (
    <div className="mt-3 rounded-xl border border-border bg-card p-2">
      <div className="flex items-center gap-3 rounded-lg bg-brand-soft px-3 py-2.5" aria-hidden>
        <IconBadge icon="photo" size="sm" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">Edit the holiday photos</span>
        <span className="tabular text-[13px] text-muted-foreground max-sm:hidden">1h 05m left</span>
        <span className="tone-fill flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium">
          <Play className="size-3.5" />
          Log 15m
        </span>
      </div>
      <div className="flex gap-[3px] px-3 pt-3 pb-2.5" aria-hidden>
        {STATES.flatMap((s) =>
          Array.from({ length: s.ticks }, (_, i) => (
            <span key={`${s.label}-${i}`} className={cn("h-3.5 flex-1 rounded-full transition-colors duration-200", s.className)} />
          ))
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 px-3 pb-1.5 text-xs text-muted-foreground" aria-label="What the colors mean">
        {STATES.map((s) => (
          <li key={s.label} className="flex items-center gap-1.5">
            <span className={cn("size-1.5 rounded-full", s.className)} aria-hidden />
            {s.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Arrow keys move the choice, as with native radio buttons. */
function RadioGroup({ labelledBy, className, children }: { labelledBy: string; className?: string; children: ReactNode }) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    const radios = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")];
    const next = radios[(radios.indexOf(e.target as HTMLElement) + step + radios.length) % radios.length];
    next?.focus();
    next?.click();
  };
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={className} onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}

function Radio({
  checked,
  onPick,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "onClick"> & { checked: boolean; onPick: () => void; "data-accent"?: string; "data-fill"?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      tabIndex={checked ? 0 : -1}
      onClick={() => !checked && onPick()}
      className={cn("outline-none focus-visible:ring-[3px] focus-visible:ring-ring", className)}
      {...props}
    />
  );
}
