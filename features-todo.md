# features-todo.md — open work

Pick one item at a time. ★ = suggested first. **[migration]** = schema change (owner runs `bun run generate` + `bun run migrate`).





## Product decisions (keep)
- No timer: time is logged after the fact (quick chips, custom duration, "ended now").
- One skill/sandbox time entry is max 3h, with a warning.
- No Kanban (status list instead), no sandbox phases, no 80-hour goals.
- Sandbox sessions are minutes + date (no start/end times).

## 0. Current round (owner's list, 2026-12-24), in this order
- [x] **Skill tags as a fixed set** **[migration]** (2026-12-24, `skillcard.tags`, `TagsDialog`): each skill has its own short tag list (max 10), set when creating the skill or later; add several at once, rename, delete. Tasks pick from that list only.
- [x] **Link a tracker task to a skill** **[migration]** (2026-12-24, `skill_id` + `skill_tag`, `SkillLink.tsx`): its logged time counts toward the skill (details in section 1).
- [x] **History** (2026-12-24, mockup B, `HistoryStrip`): "A usual day" + the hour axis stick to the top while scrolling, with a lane for the day being read; plus micro-interactions.
- [x] **Today refresh** (2026-12-24, mockups Header 1, Rows 3, Dial 2 with ticks): start times beside tasks, one time per row, tick strips, simpler dial, pointing at a task lights its time.
- [x] **Sidebar** (2026-12-24, mockup 1): New menu, badge on Today, skills and sandboxes with hours, Settings at the bottom.
- [x] **Settings** **[migration]** (2026-12-24, `user_settings`): usual hours, switches for start times, note to self and sandboxes, theme, clock. Owner runs generate + migrate.
- [x] **Sandbox list** (2026-12-24, mockup A): rows with the session ruler and 14 days, quiet and finished ones folded, entrance animation.
- [x] **Sandbox detail page** (2026-12-24, mockup B): no stat tiles, log line under the ruler, green sidebar + sandbox pages.
- [x] **App color + fill style in Settings** **[migration]** (2026-12-24): Green, Blue, Indigo, Rose, Orange; Light or Solid. Owner runs generate + migrate.
- [x] **Micro-interactions on the other pages** (2026-12-24, Overview, Skill).

## 1. Tracker
- [x] ★ **Link a tracker task to a skill** **[migration]** (2026-12-24; skills only, sandboxes are out by choice): its actual time counts there too, so no hour is logged twice. See `README.md` for the full direction and the open questions.
- [ ] ★ **Working past midnight**: a "my day ends at 4am" offset in `getUserToday()` and the client's today.
- [x] ★ **Time in the title**: `Fix auth bug 1h30` fills title + estimate (`parseTrackerDuration`, `AddTaskRow`).
- [x] **Long titles wrap** (2026-12-12): task + tomorrow titles wrap, limit 600 chars (~100 words).
- [x] **Close the day** **[migration]** (2026-12-12): ticked tasks go onto the Tomorrow list now; tasks read-only until Reopen day. Owner runs generate + migrate.
- [x] **Backlog** **[migration]** (2026-12-12): `tracker_backlog`, BacklogCard under Done, pull to today / tomorrow, ⋯ Move to backlog (not for tasks with logged time). Owner runs generate + migrate.
- [x] **Break into blocks** **[migration]** (2026-12-12, `tracker_tasks.block_size`, `BlockChips.tsx`): ⋯ presets 40/10, 50/10, 90/10 (ladder down by 10, repeats to the estimate, last block trimmed); chips log a block, last chip → done. Any order + tap again to undo **[migration]** (2026-12-26, `tracker_tasks.block_taps`). Owner runs generate + migrate.
- [x] **Dial option E** (2026-12-12; clock face: hour numbers, clock hand, Now / Left / Logged / Fits tiles).
- [ ] ★ **Keyboard flow**: `N` focuses the add row; Tab between cells; Enter → next row; Space ticks done.
- [ ] Repeating tasks ("every weekday") **[migration]**.
- [ ] "Today" card on `/dashboard`: progress, tasks done, next task (a full-width "Today snapshot" strip was mocked as Overview B on the Dec 2026 canvas; not chosen yet).
- [ ] Check the Dec 2026 Today + Overview refresh in light mode (only dark was screenshotted).
- [ ] Estimate multiplier ("you take ~1.4× your estimates").
- [ ] Overloaded-tomorrow note vs usual available hours.
- [ ] Prompt for tasks carried over 3+ days.
- [ ] Learning journal (all "one thing I learned"), weekly summary, copy day as Markdown.

## 2. Rate limiting
- [ ] Choose a store: Upstash Redis (env names still in `.env.example`) or a Postgres counter.
- [ ] `fetchResourceMetadata` (~20/min/user), Better Auth `rateLimit` (needs a shared store), mutations (~120/min/user).
- [ ] Return `{ success: false, error: "Too many requests…" }` so toasts show it.

## 3. Tests (none yet)
- [ ] Vitest + a test DB (Neon branch or PGlite).
- [ ] Ownership: user B can't touch user A's data via any action (`lib/ownership.ts`, `deleteSandboxLog`, `setMilestoneLabel`, tracker owners).
- [ ] Validation: 1–180 min caps, `zLocalDate`, `zHttpUrl`, `safeNext`.
- [ ] Pure helpers: `insights`, `milestones`, `duration`, `tracker` (`parseTrackerDuration`, `summarizeDay`, `estimateDrift`).
- [ ] `bun run test` in GitHub Actions.

## 4. Smoke test on the live site
- [ ] Skill page: add task, status (click + S/X), log +15m / "1h 30m" / "4h" warning, Undo, delete, tags, Insights.
- [ ] Sandbox: create, quick-log from card + panel (L), Undo, delete session, name a milestone, resources, delete sandbox.
- [ ] Tracker: edit cells, reorder (drag + Alt+↑/↓), delete + Undo, end of day → next day "Add to today", History.
- [ ] Sign-in: from landing, from `/sign-in?next=/dashboard/sandbox`, cancel at Google → error shown, sign-out keeps the theme.
