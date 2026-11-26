import {
  BookOpen,
  Brain,
  Briefcase,
  Calculator,
  Camera,
  Code,
  Dumbbell,
  FlaskConical,
  Globe,
  Languages,
  Layers,
  Music,
  Network,
  Palette,
  PenLine,
  Sparkles,
  Target,
  Terminal,
  type LucideIcon,
} from "lucide-react";

/**
 * Icons a user can pick for a skill or sandbox. The key is what's stored in the
 * `icon` column, so never rename a key; add new ones at the end.
 */
export const ITEM_ICONS = {
  code: { label: "Code", icon: Code },
  terminal: { label: "Terminal", icon: Terminal },
  structure: { label: "Structure", icon: Network },
  layers: { label: "Layers", icon: Layers },
  brain: { label: "Thinking", icon: Brain },
  language: { label: "Language", icon: Languages },
  reading: { label: "Reading", icon: BookOpen },
  writing: { label: "Writing", icon: PenLine },
  maths: { label: "Maths", icon: Calculator },
  science: { label: "Science", icon: FlaskConical },
  music: { label: "Music", icon: Music },
  art: { label: "Art", icon: Palette },
  photo: { label: "Photo", icon: Camera },
  fitness: { label: "Fitness", icon: Dumbbell },
  world: { label: "World", icon: Globe },
  work: { label: "Work", icon: Briefcase },
  target: { label: "Target", icon: Target },
  spark: { label: "Spark", icon: Sparkles },
} satisfies Record<string, { label: string; icon: LucideIcon }>;

export type ItemIconKey = keyof typeof ITEM_ICONS;
export const ITEM_ICON_KEYS = Object.keys(ITEM_ICONS) as [ItemIconKey, ...ItemIconKey[]];

export function isItemIconKey(value: unknown): value is ItemIconKey {
  return typeof value === "string" && value in ITEM_ICONS;
}

/** Best guess for items created before icons existed (icon is null). */
const GUESSES: [RegExp, ItemIconKey][] = [
  [/program|code|coding|dev|software|rust|python|java|script|web|engineer/i, "code"],
  [/dsa|algorithm|data struct|leetcode|interview/i, "structure"],
  [/system|design|architect/i, "layers"],
  [/language|spanish|french|german|japanese|english|hindi|chinese/i, "language"],
  [/read|book|study|learn/i, "reading"],
  [/writ|blog|journal/i, "writing"],
  [/math|calcul|statistic/i, "maths"],
  [/science|physics|chemi|biolog/i, "science"],
  [/music|guitar|piano|sing|drum/i, "music"],
  [/art|draw|paint|sketch/i, "art"],
  [/photo|video|film/i, "photo"],
  [/fitness|gym|run|sport|yoga|health/i, "fitness"],
  [/work|career|business/i, "work"],
];

export function resolveItemIcon(icon: string | null | undefined, ...hints: (string | null | undefined)[]): LucideIcon {
  if (isItemIconKey(icon)) return ITEM_ICONS[icon].icon;
  const text = hints.filter(Boolean).join(" ");
  const guess = GUESSES.find(([re]) => re.test(text))?.[1];
  return ITEM_ICONS[guess ?? "target"].icon;
}
