import { DEFAULT_ACCENT, DEFAULT_FILL, type AccentKey, type FillKey } from "@/lib/appearance";

/** What a user can change on /dashboard/settings. Theme and clock style live in the browser instead. */
export interface UserSettings {
  /** New days start with `usualFrom` + `usualMinutes`; off = set the window by hand each day. */
  usualHoursOn: boolean;
  /** Minutes after local midnight (0–1439). */
  usualFrom: number;
  usualMinutes: number;
  /** Sandboxes in the sidebar, search and New menu. Hiding keeps every sandbox and its time. */
  showSandboxes: boolean;
  /** The note to self under the day's name. */
  showNote: boolean;
  /** When each Up next task would start, beside it. */
  showStartTimes: boolean;
  /** The app's color, on every signed-in page. */
  accent: AccentKey;
  /** How strong badges, buttons, switches and bars are filled. */
  fillStyle: FillKey;
}

export type SettingsPatch = Partial<UserSettings>;

export const DEFAULT_SETTINGS: UserSettings = {
  usualHoursOn: false,
  usualFrom: 9 * 60,
  usualMinutes: 9 * 60,
  showSandboxes: true,
  showNote: true,
  showStartTimes: true,
  accent: DEFAULT_ACCENT,
  fillStyle: DEFAULT_FILL,
};
