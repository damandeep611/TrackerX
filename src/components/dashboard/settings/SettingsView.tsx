"use client";

import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Card, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { useDialMode } from "@/hooks/useDialMode";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { formatClock } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";
import type { SettingsPatch, UserSettings } from "@/types/settings";
import { MAX_AVAILABLE_MINUTES } from "@/types/tracker";
import { ThemeSwitcher } from "./ThemeSwitcher";

const CLOCKS = [
  { value: "12h", label: "12 hour" },
  { value: "24h", label: "24 hour" },
] as const;

/** /dashboard/settings on the saved settings. */
export function SettingsPage() {
  return <SettingsView settings={useSettings()} onChange={useUpdateSettings()} />;
}

export function SettingsView({
  settings,
  onChange,
}: {
  settings: UserSettings;
  onChange: (patch: SettingsPatch) => void;
}) {
  const [clock, setClock] = useDialMode();

  return (
    <PageShell width="narrow">
      <PageHeader title="Settings" description="Changes save as you make them." />

      <Section title="Your day">
        <Row
          title="Usual hours"
          text={
            settings.usualHoursOn
              ? "Every new day starts with these hours. You can still change a single day on Today."
              : "Off: each day starts without a window, and you set one on Today when you want it."
          }
          control={(id) => (
            <Switch aria-labelledby={id} checked={settings.usualHoursOn} onCheckedChange={(usualHoursOn) => onChange({ usualHoursOn })} />
          )}
        >
          <AnimatePresence initial={false}>
            {settings.usualHoursOn && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: ease.out }}
                className="-mx-1 overflow-hidden px-1"
              >
                <HoursFields
                  // Remounts when the saved hours change, so the fields follow them.
                  key={`${settings.usualFrom}-${settings.usualMinutes}`}
                  from={settings.usualFrom}
                  minutes={settings.usualMinutes}
                  onSave={(usualFrom, usualMinutes) => onChange({ usualFrom, usualMinutes })}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </Row>
      </Section>

      <Section title="On Today">
        <Row
          title="Start times"
          text="Shows when you'd get to each task, counting from now. Off, tasks are just numbered."
          control={(id) => (
            <Switch aria-labelledby={id} checked={settings.showStartTimes} onCheckedChange={(showStartTimes) => onChange({ showStartTimes })} />
          )}
        />
        <Row
          title="Note to self"
          text="The line under the day's name. Turning it off keeps what you wrote."
          control={(id) => (
            <Switch aria-labelledby={id} checked={settings.showNote} onCheckedChange={(showNote) => onChange({ showNote })} />
          )}
        />
      </Section>

      <Section title="Around the app">
        <Row
          title="Sandboxes"
          text="Off hides them from the sidebar, search and the New menu. Your sandboxes and their hours stay saved."
          control={(id) => (
            <Switch aria-labelledby={id} checked={settings.showSandboxes} onCheckedChange={(showSandboxes) => onChange({ showSandboxes })} />
          )}
        />
        <Row title="Theme" control={() => <ThemeSwitcher className="bg-surface-3 dark:bg-card" />} />
        <Row
          title="Clock"
          text="For times and the dial. A day longer than 12 hours always uses the 24 hour dial."
          control={() => <Segmented label="Clock" options={CLOCKS} value={clock} onChange={setClock} className="bg-surface-3 dark:bg-card" />}
        />
      </Section>
    </PageShell>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <Well className="divide-y divide-border/70 px-4 py-0">{children}</Well>
    </Card>
  );
}

function Row({
  title,
  text,
  control,
  children,
}: {
  title: string;
  text?: string;
  /** Gets the title's id, to label the control with it. */
  control: (labelId: string) => ReactNode;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
        <div className="min-w-0 flex-1 basis-52">
          <h2 id={id} className="text-sm font-medium text-foreground">
            {title}
          </h2>
          {text && <p className="mt-0.5 max-w-prose text-[13px] text-muted-foreground">{text}</p>}
        </div>
        {control(id)}
      </div>
      {children}
    </div>
  );
}

const toMinutes = (value: string) => {
  const m = /^(\d{2}):(\d{2})/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** From / to, saved when both fields are left with a valid pair. An end before the start means the next morning. */
function HoursFields({
  from,
  minutes,
  onSave,
}: {
  from: number;
  minutes: number;
  onSave: (from: number, minutes: number) => void;
}) {
  const [start, setStart] = useState(() => formatClock(from));
  const [end, setEnd] = useState(() => formatClock(from + minutes));
  const a = toMinutes(start);
  const b = toMinutes(end);
  const length = a === null || b === null ? null : (b - a + 1440) % 1440;
  const error =
    length === null
      ? "Enter both times."
      : length === 0
        ? "Start and end can't be the same."
        : length > MAX_AVAILABLE_MINUTES
          ? `That's ${formatDuration(length)}. A day can be up to ${formatDuration(MAX_AVAILABLE_MINUTES)}.`
          : null;
  const save = () => {
    if (error || a === null || length === null || (a === from && length === minutes)) return;
    onSave(a, length);
  };
  const field = (id: string, label: string, value: string, set: (v: string) => void) => (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="time"
        step={300}
        value={value}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        aria-invalid={!!error || undefined}
        aria-describedby="usual-hours-note"
        className="tabular w-32"
      />
    </div>
  );
  return (
    <div
      className="flex flex-wrap items-end gap-x-3 gap-y-2 pt-3 pb-1"
      onBlur={(e) => {
        // Moving from one field to the other isn't done yet.
        if (!e.currentTarget.contains(e.relatedTarget)) save();
      }}
    >
      {field("usual-from", "From", start, setStart)}
      {field("usual-to", "To", end, setEnd)}
      <p id="usual-hours-note" aria-live="polite" className={error ? "pb-2 text-[13px] text-danger" : "pb-2 text-[13px] text-muted-foreground"}>
        {error ?? `${formatDuration(length!)} a day${b! < a! ? ", ending the next morning" : ""}`}
      </p>
    </div>
  );
}
