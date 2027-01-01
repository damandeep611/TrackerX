"use client";

import type { KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { ACCENTS, type AccentKey } from "@/lib/appearance";
import type { SettingsPatch, UserSettings } from "@/types/settings";
import { Row } from "./parts";
import { ThemeSwitcher } from "./ThemeSwitcher";

const FILL_OPTIONS = [
  { value: "light", label: "Light fills" },
  { value: "solid", label: "Solid fills" },
] as const;

/** Theme, app color and fill style. The whole app follows a pick at once, this page included. */
export function LookRows({
  settings,
  onChange,
}: {
  settings: Pick<UserSettings, "accent" | "fillStyle">;
  onChange: (patch: SettingsPatch) => void;
}) {
  return (
    <>
      <Row title="Theme" control={() => <ThemeSwitcher />} />
      <Row
        title="Color"
        text="Your skills and sandboxes keep their own colors."
        control={(id) => <AccentPicker labelledBy={id} value={settings.accent} onPick={(accent) => onChange({ accent })} />}
      />
      <Row
        title="Fill"
        text="Badges, buttons, switches and bars."
        control={() => <Segmented label="Fill" options={FILL_OPTIONS} value={settings.fillStyle} onChange={(fillStyle) => onChange({ fillStyle })} />}
      />
    </>
  );
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Arrow keys move the choice, as with native radio buttons. */
function AccentPicker({ labelledBy, value, onPick }: { labelledBy: string; value: AccentKey; onPick: (key: AccentKey) => void }) {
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
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex gap-2.5" onKeyDown={onKeyDown}>
      {ACCENTS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          tabIndex={value === key ? 0 : -1}
          onClick={() => value !== key && onPick(key)}
          aria-label={label}
          title={label}
          // Gives the swatch its own color, whatever the app is using.
          data-accent={key}
          className="grid size-8 place-items-center rounded-full bg-brand text-brand-foreground ring-offset-2 ring-offset-card transition-transform outline-none hover:scale-110 focus-visible:ring-[3px] focus-visible:ring-ring active:scale-95 aria-checked:ring-2 aria-checked:ring-brand-fill"
        >
          {value === key && <Check className="size-4 animate-in duration-200 zoom-in-50" strokeWidth={2.6} aria-hidden />}
        </button>
      ))}
    </div>
  );
}
