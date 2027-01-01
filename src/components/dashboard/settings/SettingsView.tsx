"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { useDialMode } from "@/hooks/useDialMode";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { formatClock } from "@/lib/day-clock";
import { ease } from "@/lib/motion";
import type { HoursWindow } from "@/lib/usual-hours";
import type { SettingsPatch, UserSettings } from "@/types/settings";
import { LookRows } from "./LookSection";
import { Row, Section } from "./parts";
import { SectionNav } from "./SectionNav";
import { UsualHours } from "./UsualHours";

const CLOCKS = [
  { value: "12h", label: "12 hour" },
  { value: "24h", label: "24 hour" },
] as const;

const SECTIONS = [
  { id: "look", title: "Look", text: "Theme, color and how strong the fills are." },
  { id: "your-day", title: "Your day", text: "The window new days start with." },
  { id: "on-today", title: "On Today", text: "What shows on the day page." },
  { id: "around-the-app", title: "Around the app", text: "The sidebar and how times read." },
] as const;
const [LOOK, YOUR_DAY, ON_TODAY, AROUND] = SECTIONS;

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
  const [draft, setDraft] = useState<HoursWindow | null>(null);
  const hours = { from: settings.usualFrom, minutes: settings.usualMinutes };
  const { from, minutes } = draft ?? hours;
  const time = (m: number) => <span className="tabular font-medium text-foreground">{formatClock(m, clock)}</span>;
  const toggle = (id: string, key: "usualHoursOn" | "showStartTimes" | "showNote" | "showSandboxes") => (
    <Switch aria-labelledby={id} checked={settings[key]} onCheckedChange={(on) => onChange({ [key]: on })} />
  );

  return (
    <PageShell className="@container">
      <PageHeader title="Settings" description="Changes save as you make them." />

      <div className="grid items-start gap-10 @3xl:grid-cols-[11.5rem_minmax(0,47rem)]">
        <SectionNav sections={SECTIONS} />

        {/* Room below, so the last sections can reach the top too. */}
        <div className="space-y-10 @3xl:pb-[30vh]">
          <Section {...LOOK}>
            <LookRows settings={settings} onChange={onChange} />
          </Section>

          <Section {...YOUR_DAY}>
            <Row
              title="Usual hours"
              text={
                settings.usualHoursOn ? (
                  <>
                    New days start {time(from)} to {time(from + minutes)}. You can change any single day on Today.
                  </>
                ) : (
                  "Off. Each day starts without a window."
                )
              }
              control={(id) => toggle(id, "usualHoursOn")}
            >
              <AnimatePresence initial={false}>
                {settings.usualHoursOn && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: ease.out }}
                    className="-m-1 overflow-hidden p-1"
                  >
                    <UsualHours
                      value={hours}
                      draft={draft}
                      clock={clock}
                      onDraft={setDraft}
                      onSave={(w) => onChange({ usualFrom: w.from, usualMinutes: w.minutes })}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </Row>
          </Section>

          <Section {...ON_TODAY}>
            <Row
              title="Start times"
              text="Shows when you'd get to each task, counting from now. Off, tasks are just numbered."
              control={(id) => toggle(id, "showStartTimes")}
            />
            <Row title="Note to self" text="The line under the day's name. Turning it off keeps what you wrote." control={(id) => toggle(id, "showNote")} />
          </Section>

          <Section {...AROUND}>
            <Row
              title="Sandboxes"
              text="Off hides them from the sidebar, search and the New menu. Your sandboxes and their hours stay saved."
              control={(id) => toggle(id, "showSandboxes")}
            />
            <Row
              title="Clock"
              text="For times and the dial. A day longer than 12 hours always uses the 24 hour dial."
              control={() => <Segmented label="Clock" options={CLOCKS} value={clock} onChange={setClock} />}
            />
          </Section>
        </div>
      </div>
    </PageShell>
  );
}
