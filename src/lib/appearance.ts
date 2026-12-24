/**
 * The app color and fill style picked in Settings. Only keys and labels live
 * here; the values are in `globals.css` ("App color", "Fill style").
 */
export const ACCENTS = [
  { key: "green", label: "Green" },
  { key: "blue", label: "Blue" },
  { key: "indigo", label: "Indigo" },
  { key: "rose", label: "Rose" },
  { key: "orange", label: "Orange" },
] as const;

export const FILLS = [
  { key: "light", label: "Light" },
  { key: "solid", label: "Solid" },
] as const;

export type AccentKey = (typeof ACCENTS)[number]["key"];
export type FillKey = (typeof FILLS)[number]["key"];

export const ACCENT_KEYS = ACCENTS.map((a) => a.key);
export const FILL_KEYS = FILLS.map((f) => f.key);

/** What signed-out pages use too (they can't know the user's choice). Matches the base values in `globals.css`. */
export const DEFAULT_ACCENT: AccentKey = "green";
export const DEFAULT_FILL: FillKey = "light";

/** Stored values are plain text; one this version doesn't know falls back to the default. */
export const toAccent = (v: string): AccentKey => ACCENT_KEYS.find((k) => k === v) ?? DEFAULT_ACCENT;
export const toFill = (v: string): FillKey => FILL_KEYS.find((k) => k === v) ?? DEFAULT_FILL;
