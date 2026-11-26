## Design Links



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
