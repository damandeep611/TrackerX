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

## 0b. 2027 redesign, from the all-pages mockups (one page at a time)
- [x] **Today: one list** (2027-01-01, mockup T3): finished tasks above a now line, open ones below, Backlog beside the log; the dial card stays as it was.
- [x] **Skill page: forecast** (2027-01-01, mockup K6): Forecast / Plan a finish, dotted columns for weeks to come, on hold after 10 days without time.
- [x] **Overview: skills beside the trends** (2027-01-01, mockup O5): skill cards with their finish date, this week against last week, hours per day, 13 weeks; pointing at a skill shows its hours in every chart.
- [x] **History** (2027-01-01, mockup H5): filter by skill, the day picked opens beside the list, ↑/↓ walk the days.
- [x] **Sandboxes** (2027-01-01, mockups LB + DD): the list is a shelf of filling columns, the page only logs time and shows it as layers.
- [x] **Settings, Sign in, Landing** (2027-01-01, mockups S1, I1, W2). The sidebar stays as it is (owner).
- [ ] Pick a sandbox's colour yourself (now given by the order they were made) **[migration]**.

## 1. Tracker
- [x] ★ **Link a tracker task to a skill** **[migration]** (2026-12-24; skills only, sandboxes are out by choice): its actual time counts there too, so no hour is logged twice. See `README.md` for the full direction and the open questions.
- [ ] ★ **Working past midnight**: a "my day ends at 4am" offset in `getUserToday()` and the client's today.
- [x] ★ **Time in the title**: `Fix auth bug 1h30` fills title + estimate (`parseTrackerDuration`, `AddTaskRow`).
- [x] **Long titles wrap** (2026-12-12): task + tomorrow titles wrap, limit 600 chars (~100 words).
- [x] **Close the day** **[migration]** (2026-12-12): ticked tasks go onto the Tomorrow list now; tasks read-only until Reopen day. Owner runs generate + migrate.
- [x] **Backlog** **[migration]** (2026-12-12): `tracker_backlog`, BacklogCard under Done, pull to today / tomorrow, ⋯ Move to backlog (not for tasks with logged time). Owner runs generate + migrate.
- [x] **Break into blocks** **[migration]** (2026-12-12, `tracker_tasks.block_size`, `BlockChips.tsx`): ⋯ presets 40/10, 50/10, 90/10 (ladder down by 10, repeats to the estimate, last block trimmed); chips log a block, last chip → done. Any order + tap again to undo **[migration]** (2026-12-26, `tracker_tasks.block_taps`). Done blocks stay ticked (locked) when the task moves to the next day, and only the time left is planned **[migration]** (2027-01-01, `tracker_tasks.earlier_blocks`). Owner runs generate + migrate.
- [x] **Dial option E** (2026-12-12; clock face: hour numbers, clock hand, Now / Left / Logged / Fits tiles).
- [ ] ★ **Keyboard flow**: `N` focuses the add row; Tab between cells; Enter → next row; Space ticks done.
- [ ] Repeating tasks ("every weekday") **[migration]**.
- [ ] "Today" card on `/dashboard`: progress, tasks done, next task (a full-width "Today snapshot" strip was mocked as Overview B on the Dec 2026 canvas; not chosen yet).
- [ ] `recharts` + `ui/chart.tsx` are no longer used (the Overview draws its own charts): drop the package, both lockfiles.
- [ ] Estimate multiplier ("you take ~1.4× your estimates").
- [ ] Overloaded-tomorrow note vs usual available hours.
- [ ] **A push to finish** (own task, 2027-01-01; to talk through first): an evening line on a block task ("30m more finishes this today"), and a prompt for tasks carried over 3+ days: finish, shrink or drop.
- [ ] Learning journal (all "one thing I learned"), weekly summary, copy day as Markdown.

## 2. Rate limiting (built 2026-12-26)
Postgres counter: 120 changes / 20 new skills or sandboxes a minute per user, sign-in per IP. See Conventions in `CLAUDE.md`.
- [ ] Limit reads too, if a page is ever hammered (not counted now).

## 3. Tests (built 2026-12-26)
Vitest + PGlite: privacy, limits, tracker, skills, sandboxes, calculations, migrations vs schema; GitHub Actions on every push.
- [ ] `skillTask.tags` is `varchar(50)` in a database built from the migrations (should be `text[]`): a task whose tags add up to more than about 50 characters can't be saved there. Check the live column, then a custom migration **[migration]**; after it, take the `KNOWN` line out of `tests/actions/schema.test.ts`.
- [ ] Browser tests of the real pages (needs a way past Google sign-in).

## 4. Smoke test on the live site
- [ ] Skill page: add task, status (click + S/X), log +15m / "1h 30m" / "4h" warning, Undo, delete, tags, Forecast / Plan a finish.
- [ ] Sandbox: create, quick-log from card + panel (L), Undo, delete session, name a milestone, resources, delete sandbox.
- [ ] Tracker: edit cells, reorder (drag + Alt+↑/↓), delete + Undo, end of day → next day "Add to today", History.
- [ ] Sign-in: from landing, from `/sign-in?next=/dashboard/sandbox`, cancel at Google → error shown, sign-out keeps the theme.
