"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Segmented } from "@/components/ui/segmented";
import { useHydrated } from "@/hooks/useHydrated";

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Light / dark / system, in the account menu and on Settings. */
export function ThemeSwitcher({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();
  return (
    <Segmented
      label="Theme"
      options={THEMES}
      value={hydrated ? ((theme as (typeof THEMES)[number]["value"]) ?? null) : null}
      onChange={setTheme}
      className={className}
    />
  );
}
