# appearance-plan.md: app color + fill style in Settings

**Built 2026-12-24** with Green, Blue, Indigo, Rose, Orange and Light / Solid (no Outline); the rules are in `CLAUDE.md`. Delete this file when done and move what matters into `CLAUDE.md`.

## The ask (owner)
- Settings gets a color choice (7-8 colors) and a fill style choice.
- The color applies to the whole web app. Today only the sidebar and sandbox pages are green (`.tone-green`), the rest is blue.

## Answers (owner, 2026-12-24): the recommendation in all four
Mockup (step 1 done, picks pending): https://claude.ai/artifact/P5s95sBanEjSAk8C1qUivK. Its `tokens.css` has contrast-checked values for all 8 colors in both themes, incl. the moved done / past-window colors, and the fill rules.

1. **Fill styles**: Solid / Light / Outline. Recommended: mock up all three, keep the ones the owner likes.
2. **Starting look** before anyone picks: recommended Green + Light.
3. **Landing + sign-in**: signed-out pages can't know the user's choice. Recommended: they take the starting color, so they match the app (they are blue now, as is the app icon in `src/app/apple-icon.tsx`).
4. **"Done" when the app is green** (see Clashes): recommended: done turns blue.

## Colors (8)
Owner approved Green, Blue, Orange (2026-12-24). Rejected: round 1 Teal, Sky, Violet, Pink, Graphite; round 2 Lime, Sand, Rosewood, Lilac, Steel. The owner then asked for the most used dashboard colors. Round 3, waiting for the owner: Indigo, Purple, Rose, Yellow, Mono (black in light, white in dark).
Needs a second token, `--brand-fill`: `--brand` is the shade readable as text, `--brand-fill` the strong one for fills and marks (they differ for Indigo, Purple, Rose in both themes, Orange and Yellow in light).
Clashes now: Green → done turns blue; Orange → past window yellow; Yellow → past window orange; Rose → delete moves toward orange-red. Notes below about Teal, Violet and Graphite no longer apply.
No plain red or amber: they mean "delete / error" and "past your window".
Each needs, for light and dark: `--brand`, `--brand-foreground`, `--brand-soft`, `--ring`.
Contrast to check with a small script: brand as text on card and on surface-2 ≥ 4.5:1, brand-foreground on brand ≥ 4.5:1.

## Clashes to solve (the real work)
Color carries meaning on Today and History, so an accent must not look like a status.
- `brand` = in progress and `success` (green, hue 155) = done, side by side in the dial, ticks, block chips, Today's log and History bars. With Green or Teal they look the same → those accents also redefine `--success` + `--success-soft`.
- `warning` (hue 70-75) = past the window. With Orange → move `--warning` toward yellow, and check it against `--danger` too.
- Overview tiles use `--chart-1..4` (blue, violet, orange, emerald) and the average line is `--chart-2`. `--chart-1` should follow the accent; whichever chart color sits near the accent has to move.
- Graphite: "in progress" vs planned (muted grey) in the dial and ticks must stay distinct.
- Skill colors are the user's own data: the accent never changes them; the fill style does apply to their badges.

## Fill style: what it changes
- Changes: icon badges, count badges, `brand` buttons, switches, checked boxes, the sandbox ruler marks, chart bars, the month calendar's cells.
- Stays solid in every style: ticks, dots, the dial's arcs, thin edge marks, and heatmap steps (too small, or the shade is the data).
- Done through tokens, so components don't branch: `--fill`, `--fill-foreground`, `--fill-line` → `bg-fill text-fill-foreground border-fill-line`. For a badge in a skill's color, compute them from that color.
- `IconBadge soft` goes away: the setting decides, the sidebar is no longer special.

## How it works
- **Saved in** `user_settings` (follows the user across devices): `accent text default 'green'`, `fill_style text default 'light'` **[migration, owner runs generate + migrate]**. zod enums; an unknown stored value falls back to the default.
- **List of colors** in one pure file, `src/lib/appearance.ts` (key + label); values only in `globals.css`, no hex.
- **Applied with** `data-accent` + `data-fill` on the dashboard wrapper in `app/dashboard/layout.tsx` (a small client component reading `useSettings()`, so a pick shows at once). CSS sets the tokens on the page root: `:root:has([data-accent="violet"]) { … }`, `.dark:has([data-accent="violet"]) { … }`. The root is needed because dialogs, menus and toasts render outside the wrapper.
- Settings are already prefetched by the layout, so the right color is there on first paint: no flash, no cookie, no script.
- Remove `.tone-green` and every use: `Sidebar.tsx`, `SandboxListView`, `SandboxDetailView`, `SandboxDialogs`, `SessionList`, `QuickLog`, plus `AppearanceDialog`'s `className` and `undoToast`'s `className` option if nothing else uses them.

## Settings page
New card "Look", with Theme moved into it:
- Theme (as now).
- Color: 8 round swatches in one row (two on phones), radio group with arrow keys, name in the tooltip and `aria-label`, check on the chosen one.
- Fill: 2-3 small tiles, each drawing a badge, a button and a bar in that style.
- Small live preview (a task row and a bar) so a pick can be judged without leaving; the whole page changes too.

## Steps
1. Mockup on claude.ai (dark + light): the Look card, working on Today, Overview, a sandbox and the sidebar, with all 8 colors and 3 fills. The clashes are judged here. Owner picks.
2. Tokens in `globals.css`, `lib/appearance.ts`, contrast script.
3. Schema, types, action, `readSettings`; owner runs generate + migrate **before** using it (settings are read by every dashboard page, so the new columns must exist before deploy).
4. Wrapper, remove `.tone-green`, swap filled pieces to the fill tokens.
5. Settings card.
6. Check every page × 8 colors × fills × light/dark with a temporary preview route (a contact sheet), incl. dialogs, toasts, phone width. Then delete the route.
7. `CLAUDE.md` (color rules, settings), `bun run build` + `bun run lint`.

## After this
Micro-interactions on Overview and the Skill page (`features-todo.md`).
