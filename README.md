## Design Links

- Today redesign mockups (note row, dial with time stamps, task list): https://claude.ai/artifact/1N2iyqVxsRTwayxB4fJdck (round 4 = what shipped)

## Done: Today redesign (2026-11-30)

- **Note to self** sits under the day header as a tinted row (was under the dial). Longer notes get smaller text.
- **Dial** shows the window's start and end times on the ring (e.g. 7:00 am → 5:00 pm for a 10h window), the current time in a pill, and only 2–3 hour numbers. Status colours: green done, blue in progress, grey planned, amber past the window. Works in 12h and 24h.
- **Now** is a compact two-line card.
- **Task rows** are one line: no details field (`tracker_tasks.notes` dropped in migration `0032`), titles at 80% size.
- **Carried tasks** show "Nd ago" counted from the day they were first planned.


## Direction: the tracker is the one place to enter time (2026-11-21)

**Why:** the tracker's daily loop (plan → do → write actual time → review → carry over) works. Skills and sandboxes each have their own way to log time (task log control, quick-log chips, custom duration), which adds friction and risks logging the same hour twice. Both are the same data underneath: a target in hours plus logged minutes, fed to `buildProjectInsights`.

**Plan**
1. A tracker task can link to a skill or sandbox ("DSA practice · 1h30 → Skill: DSA"). **[migration]** nullable `skill_id` / `sandbox_id` on `tracker_tasks`. Project totals = existing logs + linked tracker actuals; old logs stay as history.
2. Skill and sandbox pages become progress pages: keep progress, dial, ETA, insights, resources; remove time entry. Add a "Work log" (linked tracker tasks, reusing `TaskTable`), a small undated backlog that sends a task to today/tomorrow (replaces To do / Doing / Done), and an optional "Log" button that creates a done tracker task for today.
3. Later, maybe: merge skills + sandboxes into one "Projects".

**Trade-offs:** the 3h vs 12h cap stops mattering once tracker time is the source. Skill task statuses, tags and descriptions would go.

**Open questions (answer before planning step 1)**
1. Are To do / Doing / Done or tags on skill tasks used?
2. Are sandbox resources and named milestones used? (Kept either way.)
3. Keep skills and sandboxes separate, or open to merging later?
