# Feature spec: The Folia look — the seating plan

**Status: built, not yet tried on live data.** No migration. No server action or query changes.

**Visual and layout only, plus shorter ways in.** The look and the layout change. No feature,
data, server action, query or route is added, removed or changed. Every button, menu, filter,
panel and shortcut stays and does what it does today. The only additions are shorter ways in to
existing screens, following Folia's patterns (spec 62 §4.4). Each adds a way in and takes none
away.

**Nothing public changes** (spec 62's list: the wedding site, RSVP, registry, shared boards and plans, day links, sign-in pages, printed sheets).

**Depends on:** spec 62 (the shell and shared parts, the dialog), specs 53, 57, 59 and 60 (the
seating workspace, venue designer and canvas).

The seating plan in Folia's full-bleed canvas layout, carrying everything WEDPLAN's seating
does:
- a plan per event, with spaces, layouts and drafts;
- the Tables and Room views;
- the guest tray;
- the library, venue drawing and table styles;
- rules, décor and dishes, food and dietary needs;
- snapshots and undo/redo;
- share links, exports and print.

## References

| Live, empty canvas | Demo, populated | Demo, table dialog |
| --- | --- | --- |
| ![Seating canvas](reference/folia/seating-canvas.png) | ![Seating populated](reference/folia/demo-seating-canvas-populated.png) | ![Table dialog](reference/folia/demo-seating-table-dialog.png) |

## 1. What was asked

> "Replicate the exact UI but keep my features my own."

## 2. Story

Ray opens the seating plan for the reception and clicks **Focus on the plan**. The whole window
becomes a grid canvas. At the top are the Layouts and Rooms tabs. A slim rail of panels floats
on the left, and the tools toolbar floats at the bottom centre. At the bottom left, a pill reads "2 × 2 ft · 12 tables · 120 chairs ·
96 seated". Seated chairs are dark green circles with initials; empty ones are white with a +.
He clicks table 5 and today's table drawer opens, now drawn like Folia's table dialog, with the
table large and a pill on each chair.

## 3. The screen

### 3.1 Two layouts, both kept

The seating page keeps its two layouts and the button between them.

- **The seating page** (Tables or Room view, with the guest tray beside it) takes spec 62's page
  header: title "Seating", description "Design your reception layout with tables and seating
  arrangements". Its controls are all restyled in place, none removed (§3.6).
- **Focus on the plan** (today's full-window mode, spec 59) is Folia's full-bleed canvas. It is
  opened by the same "Focus on the plan" button and left by the same "Back to the seating page"
  button or Esc. §3.2–§3.5 describe it.

The seating page's panels and the focus toolbars use the compact density (spec 62 §5.15).

### 3.2 Focus: top bar

Today's focus header, in Folia's tab style. From left to right:

1. **Back to the seating page**.
2. The event's name.
3. **Layouts** (the live one and drafts) and **Rooms**, each as a Folia tab: a 15px/500 label
   with a 2px `app-primary` top border and a ▾ that opens today's popover.
4. **Undo** and **Redo** (icons, with today's live "Undone: …" label).
5. **Hide panels** (\).
6. **Lock room**.

### 3.3 Focus: left rail

Today's rail of panels, as a vertical floating pill 48px wide, 16px from the panel's edges, on
`app-surface` with a 1px border and the floating shadow. It holds one 40px icon button per
panel, every one of today's eight in today's order: **Guests**, **Library**, **Venue**,
**Styles**, **Food**, **Rules**, **History**, **Settings**. The open panel's button sits in an
`app-fill` circle.

### 3.4 Focus: panels

Each panel opens beside the rail as a 320px card (12px radius, floating shadow). Its header
holds the panel's name, today's **Pin / Unpin**, and ×. Pinned, it sits beside the plan; unpinned,
it floats over it, as today. The selection inspector and the table drawer float on the right in
the same style.

### 3.5 Focus: tools toolbar and status pill

- **Tools toolbar:** today's "Plan tools" toolbar as a floating pill at the bottom centre (where
  it is today), with every tool and its key: **Select**, **Hand**, **Walls**, **Curved wall**,
  **Area**, **Text**, **Note**, **Measure**, **Stamp**, **Select several**.
- **Zoom group** at the toolbar's end: **−**, the zoom % (opening today's menu: Fit the room,
  Zoom to selection, the preset percentages, Navigation Trackpad / Mouse), **+**.
- **Status pill:** today's summary bar as a floating pill in the bottom-left corner: grid key
  "▢ 2 × 2 ft" · tables · chairs · seated, at 13px. It is read-only, as today.
- The right-click **Plan actions** menu stays as today, restyled.

### 3.6 Every control on the seating page today, and where it is

| Control today | Where it is |
| --- | --- |
| Left panel tabs: Guests · Library · Venue | Same place, as underline tabs |
| Guest tray (search, table, tag, side, who to show) | Same place, in a card |
| Tables · Room switch | Same place, as a view switcher (spec 62 §5.4) |
| Undo, Redo, "Undone: …" | Same place, icon buttons |
| Show menu (names, seat numbers, layers) | Same place, secondary button with ▾ |
| Focus on the plan | Same place, secondary button |
| Share, Export, Print | Same place, right-aligned secondary buttons |
| Space tabs | Same place, in Folia's tab style |
| Holding banner and Put down; error banner and Dismiss | Same place, in spec 62's prompt-banner style |
| Rules, Styles, Food, Settings, Snapshots, Day activity, Reveal panels | Opened exactly as today |
| Table drawer | As today, restyled (§3.8) |
| Focus mode's header, rail, panels, tools and zoom | §3.2–§3.5, all kept |

### 3.7 Drawing tables and chairs

- **Table:** `app-surface` fill, 1.5px `#A1A1AA` stroke, and the number or name centred in
  16px/600.
- **Seated chair:** a filled `#1F6B4F` circle with the guest's initials in 10px/600 white.
- **Empty chair:** an `app-surface` circle with a 1px `app-line` border and a 10px + in
  `app-faint`. Clicking it does what clicking an empty chair does today.
- **Colour by** (meal, side, tag…) replaces the seated fill with its own colours, as today.
- **Background:** the canvas grid is 1px `app-line` at the plan's grid size on `app-panel`.
- **Only on the planner's canvas.** Exports, print sheets, the view-only shared plan (`/p`) and the
  day-link seating module use the same drawing code, and they keep today's drawing exactly. The
  new look is passed in only by the planner canvas; everything else gets today's look by
  default.

### 3.8 The table drawer, in the look of Folia's table dialog

Clicking a table opens today's table drawer, exactly as now, with everything it holds. Only its
look follows Folia's table dialog (`demo-seating-table-dialog.png`):

- **Header:** the table's name at 20px/600 (renamed as today), with a 14px `app-muted` subtitle of
  its style, size and seat count, e.g. "66-inch round table · 10 seats", and a ×.
- **Chairs section:** the table drawn large with a pill on each chair, "Empty ▾" or the guest's
  first name ▾. Each pill opens today's chair choices as a 320px popover in Folia's style: a
  search field, then guests with a green 12px chip "Table 6" where seated elsewhere and their
  tags as purple chips.
- **Food, dietary, décor and every other section:** as today, in spec 62's cards and chips.
- **Buttons:** today's, in Folia's styles; a delete is the destructive style (spec 62 §5.12).

### 3.9 Tables view

The grid of table cards takes spec 62's card, with the table drawn small at the top of each
card. Clicking a card does what it does today.

### 3.10 Phone and tablet

Spec 68 sets the phone layout. On this screen, today's phone seating stays with all its
controls, restyled.

## 4. Not in this spec

- Any change to what seating can do. Every button, tool, panel, menu and shortcut stays (§3.6);
  this is layout and drawing only.
- Folia's "Pro" and "Beta" badges.

## 5. Build order

1. The seating page restyle (§3.1, §3.6).
2. Focus: top bar, rail and floating panels.
3. Focus: tools toolbar, zoom group, status pill.
4. Table and chair drawing on the planner canvas only (exports, print, `/p` and day links share
   the drawing code and must stay pixel-identical, so check the exports
   still match).
5. Table drawer restyle.
6. Tables view cards; phone.

## 6. Test plan

- Existing seating unit tests pass unchanged (`plan-drawing`, `table-closeup`, `venue-layer`,
  `exports`).
- Headless Chromium at 1366×1024 with a sample plan, compared by eye with both demo references.
- Keyboard: every rail and toolbar button reachable by Tab with a name; seating a guest
  from the drawer works with no mouse, as today.
- The view-only share link and print pages look as they do today.
- The screenshot sweep (spec 62 §5.16) before and after; every control in §3.6 checked. Exports,
  print, `/p` and the day-link seating module are pixel-identical.
- typecheck, test, build.

## 7. Answered (2026-11-30)

| Q | Question | Answer |
| --- | --- | --- |
| 1 | Seated-chair colour | **Dark green** `#1F6B4F`, as in the reference. |

Decided: the seating page opens as today, and "Focus on the plan" opens Folia's full-bleed
canvas. Clicking a table opens the drawer, as today. The sidebar gains Seating (spec 62 §4.5).

## Build status

Built on branch `claude/magical-franklin-bjmxvi` (session 67). Verified: typecheck, unit tests, `npm run build`, the public-page sweep (no differences), and headless Chromium on scratch pages with stub data. Not verified: a signed-in planner page on live data, a real phone, Safari.

Built: the seating page restyle, focus top bar, floating rail and panels, floating tools toolbar and status pill, planner-only table and chair drawing, table drawer look. Shared drawing files (`plan-drawing`, `exports`, `shared-plan`, `zoom-plan`, `notes-layer`, `table-closeup`, `venue-layer`) are unchanged. Not built: the drawer's chair pills and chair popover, the canvas grid colour and size key.
