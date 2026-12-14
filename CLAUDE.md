# CLAUDE.md — clockeden (repo: TrackerX)

Personal app for putting in hours and seeing honest progress.
- **Skills**: tasks (To do / Doing / Done) with quick time logs toward an hour target. Each skill has an icon + color (round badge).
- **Skills page** (`/dashboard/skills/[slug]`, full width, no max width): progress card in one row on wide screens (`SegmentedProgress` | This week / Streak / Finish | "Where the Nh went": one bar split by task, `HoursSplit`, legend in two columns; it drops under the bar below `xl`), then the work card (`SkillWorkTabs`: pill tabs Doing / To do / Done / Sessions; Sessions = time entries newest first from `getSkillSessions`, loaded when the tab opens; the add row sits at the card foot) beside a 380px column (20rem below `xl`) with Last 8 weeks + Time by tag (`SkillSideCards`). There is no Insights tab.
- **Sandboxes**: deep-work projects with an hour target. Detail page has two tabs: Overview (progress card: four stat tiles, then the ruler: the target split into milestone stretches, names above (click to rename), every session a mark as wide as its time, a line at the total; below it the month calendar (pick a day) beside that day's sessions (`DaySessions`) + Log a session) and History (every session grouped by month, with a month index).
- **Tracker** (`/dashboard/tracker`): the daily plan. Header (day name + the note to self as one line under it, `ReminderNote`) → one card with three big tabs (`TaskTabs`; each tab shows a dot, its count and a time: Up next = planned, Done = logged, Backlog = how many waited 7d+ or the estimate total; Wrap up sits in the card footer whatever tab is open, hidden once the day is closed). Up next (▶ pins a task as current: it sits on top of the list with a brand tint + edge, a live dot, ⏸ to release, and a strip with logged / estimate, progress bar and +15m/+30m/+1h; there is no separate Now card and no drag-to-Now) / Done (a Planned / Took / ± vs estimates line over the done tasks that have both, then the list); right rail = 24h/12h dial (`DayClockCard`), `DayRailCard` = one card with two pill tabs: Today's log (`TodayLogList`, time entries newest first at the time entered) / Tomorrow (`TomorrowList`); a tab with nothing to show is dropped and the card falls back to a plain title. On phones: dial, tasks, then log + tomorrow. End-of-day review (sheet) with **Close the day** at its foot: ticked open tasks go onto the day's Tomorrow list now, Up next becomes `ClosedDayCard` (Review / Reopen day), the day's tasks + window are read-only and the dial shows only logged time; Reopen day takes the moved items back off the list. Carry-over into the next day via the "from yesterday" banner. **Backlog** (`BacklogPanel` in `BacklogCard.tsx`, the third tab on every day): undated tasks with an age chip (amber from 7d), tick → Add to today / Add to tomorrow (`pullBacklogItems`), add row reads a time in the title; ⋯ on an open task with no logged time → Move to backlog (Undo pulls it back). Task rows: title, est / actual, ▶ ⋯; long titles wrap onto more lines (`InlineText wrap`, up to `MAX_TRACKER_TITLE_LENGTH` = 600 chars ≈ 100 words); there is no task details field. **Break into blocks** (⋯ submenu, open tasks): presets 40/10 · 50/10 · 90/10 (`BLOCK_PRESETS`, stored as `tracker_tasks.block_size`); `blockLadder` in `lib/tracker.ts` drops by 10 and repeats to cover the estimate, last block trimmed; no estimate → one full ladder becomes it. `BlockChips` under the title: done blocks come from the logged time (green ✓), the next is brand, a part-logged one fills; a chip logs up to its block's end, the last one finishes the task (settle + `completeTask`). No breaks are shown. Add a task: a time at the end of the title (`Fix auth bug 1h30`, `45m`, `2 hours`, `(1h)`; unit required) becomes the estimate when the estimate field is empty (`splitTitleTime` in `lib/tracker.ts`); the estimate field previews it in brand. History (`TrackerHistory`) = every day of the 13 weeks as a bar across the hours (window band, logged time where it happened via `buildClockSegments`: green finished, brand open, amber outside the window, a now line today), "A usual day" histogram of the last 14 days on top, grouped by week (total, % of plan, best day); a row opens to its tasks (time, est, actual), the note and Open <day>; days with nothing are "off".
- **Overview** (`/dashboard`): header with Open Today + New skill; tracker KPI tiles straight on the page under one heading line with History › (`KpiPanel` / `KpiTile`, captions wrap); hours per day (weekday + date labels, dashed 14-day average = the Daily average tile, today outlined); a 13-week heatmap (Hours / Plan, 5-step scale, today outlined, future days dashed); then skills (filter tabs + Add skill button, no add card).

Open work: `features-todo.md`. Current product direction (tracker as the one place to enter time): `README.md`.

## Working rules
- **The owner runs all git and DB commands** (commit, push, `bun run generate`, `bun run migrate`). Never run them and never add a co-author line; give the owner the commands.
- One task at a time. Finish with `bun run build` + `bun run lint` (0 errors, 0 warnings), update this file if structure or conventions changed, then ask before starting the next task.
- Never read `.env*` other than `.env.example`.
- Port 3000 is the owner's other project; never kill it. Stop dev servers by PID.

## Stack
Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 + shadcn/ui + Radix · `motion` (import from `"motion/react"`) · next-themes · Neon Postgres (`@neondatabase/serverless` Pool) + Drizzle 0.45 · Better Auth 1.7 (Google only) · TanStack Query 5 over Server Actions · Recharts via `ui/chart.tsx` · lucide-react (the only icon set) · zod 4 · date-fns · react-hot-toast · bun (pnpm is broken on the owner's machine). No tests and no rate limiting yet.

## Commands
- `bun run dev` / `bun run build` / `bun run lint` (`eslint .`, flat config).
- DB: `bun run generate` + `bun run migrate` (files in `migrations/`; `0033` = `tracker_task_logs`). **Never `drizzle:push`.** If `drizzle-kit migrate` exits 1 without an error, run the drizzle-orm migrator in a small node script to see it.

## Where things are
```
src/actions/        Server Actions, one file per domain: skillCard, skillTask, timeLog, sandbox, tracker,
                    dashboardInsights, skillInsights. The only route handler is Better Auth (app/api/auth).
src/app/            routes (below); providers/ (QueryProvider, AppearanceProvider = next-themes + MotionConfig);
                    the root layout holds the only <Toaster>
src/components/ui/  design system primitives (including `kpi-tile.tsx`)
src/components/dashboard/<feature>/  home (TrackerKpis, HoursPerDayCard, ActivityHeatmap), skill-page (SkillPage, SkillWorkTabs, SkillSideCards, TaskList = one status), skillcardComponents, sandbox (SandboxProgressCard = tiles + session ruler, MonthHoursCard (day picker), SessionList = DaySessions + SessionHistory, QuickLogPanel), tracker (ReminderNote, TaskTabs, TaskTable (`bare` = no card, inside the tabs; + the pinned current row: `NowStrip`, `LiveDot`; `BlockChips`), ClosedDayCard (`bare` inside the Up next tab), BacklogCard (`BacklogPanel`), DonePanel, DayClockCard, DayClock, DayRailCard (TodayLog = `logEntries` + `TodayLogList`; TomorrowCard = `TomorrowList`, shared with EndOfDayCard)),
                    sidebar (nav-config.ts, CommandPalette = Ctrl/⌘K),
                    IconPicker.tsx (icon/color pickers + AppearanceDialog)
src/components/landing/  landing page ("notebook"): Hero, DayTimeline (a Monday at 7:40 / 10:45 / 2:00 / 6:15, each with a small
                    working demo built from real pieces: splitTitleTime, DonePanel, DrawnCheck/StrikeLine, RollingText),
                    OverTheWeeks (Skills / Sandboxes / Overview list, each with an animated panel; auto-advances in view, pauses on hover), Sections (Inside, Faq, FinalCta, footer); fonts.ts = Newsreader (`font-serif`) +
                    Instrument Sans (`font-landing`), loaded only on `/`
src/db/schema/      schema.ts (skills; re-exports sandbox-schema + tracker-schema), auth-schema.ts
src/hooks/          domain hooks (useSkills, useSkillPage, useSandbox, useTracker, useDashboardAnalytics) + UI hooks (useNowMinute, useDialMode)
src/lib/            server-only: require-user, ownership, validation (zod helpers), skill-hours, user-today
                    pure: duration, insights, milestones, tracker, day-clock, query-keys, skill-colors, item-icons, safe-next
src/types/          shared types + limits: MAX_ENTRY_MINUTES = 180, MAX_TRACKER_TASK_MINUTES = 720, MAX_TRACKER_TITLE_LENGTH = 600, MILESTONE_STEP_HOURS = 20
src/proxy.ts        sends signed-out /dashboard/* visits to /sign-in?next=… (UX only, not an auth check)
```

## Routes
| URL | Client component | Data |
|---|---|---|
| `/` | landing (server checks session for the CTA) | sample data in the demos |
| `/sign-in` | Google button; handles `?next=` + `?error=` | — |
| `/dashboard` | `HomeDashboard` | skills, dashboard insights (subtitle + skill cards), tracker history (KPIs, chart, heatmap) |
| `/dashboard/skills/[slug]` | `SkillPage` | tasks (+minutes), insights, tag suggestions, sessions (Sessions tab, latest 200 + count) |
| `/dashboard/tracker` | `TrackerPage` | day (`?date=`), history (`?tab=history`, the sidebar's History), `?add=1` focuses Add a task |
| `/dashboard/sandbox` | `SandboxListView` | sandboxes with totals + 14-day activity |
| `/dashboard/sandbox/[sandboxId]` | `SandboxDetailView` | overview + logs (up to 2000, newest first); `?tab=history` = all sessions by month |

Every dashboard page: server prefetch → `HydrationBoundary` → client component; `loading.tsx` / `error.tsx` / `not-found.tsx` exist.

## Data model
- `user` → `skillCard` → `skillTask` → `timeLog` (timeLog also has `skill_id`, `user_id`). `skillCard.slug` is unique per user.
- `icon` on `skillcard` and `sandboxes` is a key from `lib/item-icons.ts` (null = guessed from name/category); render with `IconBadge`.
- `user` → `sandboxes` → `sandbox_logs` (minutes + `logged_date`), `sandbox_milestones` (named markers only). Totals are summed from logs.
- `getTrackerHistory` returns 91 days (`TRACKER_HISTORY_DAYS`, 13 weeks) of `TrackerDaySummary` (with each task's title, times and logs, for History's bars); Overview and History share that query.
- `user` → `tracker_days` (unique `(user_id, date)`, optional `available_from` + `current_task_id`, `reminder` = the note to self, copied into each new day, `closed_at` = Close the day) → `tracker_tasks` (ordered by `position`) → `tracker_task_logs` (one row per time entry: `minutes`, `logged_at`, `from_done`), and `tracker_tomorrow` (`carried_from` + `source_task_id` on items Close the day moved). A day row is created on first write; a missing day reads as empty. The "from yesterday" banner reads the latest earlier day (≤14 days back); for a closed day it reads only the Tomorrow list (the carried tasks are already on it). Task writes on a closed day fail with `DayClosedError` (`assertDayOpen`); the note, learned and Tomorrow list stay editable.
- `tracker_tasks.carried_from` = the day the task was first planned; carry-over keeps it, so the "Nd ago" chip counts from the original day (rows carried before 2026-11-30 only have the previous day).
- Time logs: `actual_minutes` stays the total. Raising it adds a log stamped now; lowering it trims the newest logs (`writeActualChange` on the server, `adjustLogs` in `lib/tracker.ts` for the optimistic update). The done panel calls `completeTrackerTask` (log + done in one write, `from_done = true`); unticking removes only `from_done` logs.
- Dial (`lib/day-clock.ts` → `DayClock`): each log is drawn ending at its `logged_at` (overlaps: the newer keeps its end, the older moves before it); actual time with no log (older rows) is packed from the window start; planned work is packed from now (today) or the window start, around logged time. Outside the window = `over` (warning). Logged segments carry `done` so finished-task time draws green.
- Done panel (`DonePanel.tsx`): ticking an open task (its row circle, also on the current row) slides a card in from the right: "Nm left on the estimate" with Log Nm (`warning-soft`) / Done at <logged> (`success`, logs nothing) / ✕; other amounts go in the row's actual cell. No estimate → time field + the same two buttons. Nothing left to log → done straight away. Esc or a click outside cancels.
- `user` → `tracker_backlog` (title, estimate, `added_on` = first planned; newest first, max `MAX_BACKLOG_ITEMS` = 200). Pulled items keep their age as `carried_from` on the task / Tomorrow item. Read with `useTrackerBacklog`, change with `useBacklogActions(date)` (key `queryKeys.tracker.backlog()`).
- All FKs cascade (except `tracker_days.current_task_id` → `ON DELETE SET NULL`), so delete the parent only. Sandbox and tracker child tables have no `userId`: check ownership through the parent.

## Conventions
- **Server Actions**: `const userId = await requireUser()` → validate with zod (`parseInput`, or `tryParseInput` when returning `{ success, error }`) → check ownership of every client id (`lib/ownership.ts`) → scope every query by user. Every export of a `"use server"` file is a public endpoint, so internal helpers go in `src/lib/` with `import "server-only"`. Use `db.transaction` for multi-table writes.
- **Auth**: use `requireUser()` / `requirePageUser(path)` / `getCurrentUser()` from `@/lib/require-user`, never `auth.api.getSession`.
- **Fetching**: the server page calls `requirePageUser`/`requireUser` first, then `getQueryClient()` → `prefetchQuery` (keys from `lib/query-keys.ts`) → `HydrationBoundary`. Clients read through the domain hook. No `useEffect` fetching.
- **Mutations**: in hooks; optimistic `setQueryData` in `onMutate`, rollback in `onError`, targeted `invalidateQueries` in `onSettled`. Skip `temp-` ids in follow-up actions. Reversible actions use `undoToast`, not a confirm dialog.
- **Dates**: skill and sandbox logs store the user's local date at UTC midnight (client sends `localDateKey()`; server accepts ±2 days). Server "today" = `getUserToday()` (from the `tz` cookie). Bucket with `to_char(logged_date,'YYYY-MM-DD')`, format with `timeZone: "UTC"`. Tracker tables use Postgres `date` columns and `zDateKey`.
- **Limits**: one skill/sandbox time entry is 1–180 min (UI + zod, with a warning). Tracker task times go up to 12h. A tracker day's logged time (sum of actuals) is capped by `dayLogCap` in `lib/tracker.ts`: today = minutes since local midnight, a past day = 24h, a future day = 0; estimates aren't capped. The server checks it under a row lock on the day (`assertDayRoom` in `trackerActions.ts`, user clock from `getUserNow()`, 2 min grace); `useTracker` checks first and toasts `dayFullMessage`; the UI gets `logRoom` (the current row's quick-add buttons disable, the done panel offers only what fits).
- **Queries**: no N+1; aggregate with `GROUP BY` / `inArray` / joined subqueries.

## Design system
- Look: calm near-black / soft-white surfaces, panel inside panel, hairline borders, monospace tabular numbers with a muted unit, small bar sparklines, segmented progress, delta chips, pill tabs, one accent per metric. Light + dark. Calm and professional: no flashy gradients.
- Tokens (`globals.css`): surfaces `bg-background` → `bg-card` → `bg-surface-2` → `bg-surface-3`; text `text-foreground` / `text-muted-foreground` / `text-subtle-foreground`; lines `border-border` / `border-border-strong`; accents `brand`, `success`, `warning`, `danger` (+ `-soft`), charts `var(--chart-1..5)`. shadcn `accent` is a hover surface, not a brand color.
- Shape: cards `rounded-2xl`, wells `rounded-xl`, controls `rounded-lg`, chips `rounded-full`; shadows `shadow-panel` / `shadow-raised`.
- Sidebar: search (Ctrl/⌘K), Today (open-task count) / Overview / History / Sandboxes, skills with hours, Add a task (N). Landing is always dark (`.dark` wrapper), serif headings, and explains usage in words with at most one small app fragment per step (not a catalogue of dashboard screens). Its hero entrance is CSS (`.landing-rise`) so it shows before hydration.
- Composition: `PageShell` + `PageHeader`; KPIs = `KpiPanel` / `KpiTile` (Overview) or `StatCard` in `StatGrid` (Skill insights); `Card` > `CardHeader` + `Well` + `CardFooter`; `EmptyState`; overlays = `Dialog` / `Sheet`.
- Rules: tokens and `components/ui` only. No raw hex, no hand-rolled buttons/modals, nothing below `text-[11px]`, icon buttons need `aria-label`.
- Motion: presets in `lib/motion.ts`; reduced motion is respected globally. `RollingText` (ui/metric) rolls a changed value; `ProgressBar glowOnChange` brightens on change.
- Today micro-animations: ticking settles (`useSettle` in `DonePanel.tsx`: check draws, `StrikeLine` sweeps, ~380ms, then the row folds out of Up next and lands in Done with a green wash; Done count rolls). Making a task current folds it out of the list and unfolds it on top (brand edge grows, strip opens, the dot breathes). Quick-add floats "+15m" from the button, the logged number rolls, the bar glows, the row's actual cell washes. Dial arcs glide (`Arc` in `DayClock.tsx`) and its centre rolls; new Today's log entries slide in with a highlight. Row ▶ ⋯ slide in on hover, the check shows a faint preview, the add row's + turns while focused.
- Dial (option E, a clock face): SVG for the ring, 60 minute ticks inside it, the hand (today only) and a centre dot; all text (12 hour numbers inside the ring: 1–12, or 00·02…22 on the 24h dial, the one by the hand brighter on a well patch; window start/end stamps; now pill) is HTML placed over it by %, so it stays ≥11px. No centre text. Under it four tiles: today = Now / Left (window) / Logged / Fits (`fitInWindow`, same count as Up next) + the work-vs-window chip; other days and a closed today = Logged / Planned / Available / Done. Colours by state: `success` done, `brand` in progress, muted grey planned, `warning` past the window.
- Fits-in-your-day marker (Up next, today, window set): `fitInWindow` in `lib/day-clock.ts` counts tasks in order whose remaining estimates fit between now and the window end (after the current task's remaining time); stops at the first task with no estimate. Faint `brand` hairline on their left + a dashed divider with "N fit before 5:00 pm" (or "Nothing more fits…" above the list).
- Note to self: one line under the day name with a `chart-2` pin, click to edit; text gets smaller as the note gets longer (15 → 14 → 13px).

## Visual QA without login
Add a temporary public route (e.g. `src/app/design-preview/`) that renders the components, `bun run build`, then `node node_modules/next/dist/bin/next start -p 3458`, screenshot with headless Chromium in dark, light and at 390px (`--force-prefers-reduced-motion` so count-ups show final values). Delete the route afterwards.
- `TrackerView` is presentational (data in, actions out), so a preview page can render it with local state and no login. Edge headless (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe --headless=new --force-dark-mode --screenshot=…`) works here, but it won't go narrower than ~496px.
