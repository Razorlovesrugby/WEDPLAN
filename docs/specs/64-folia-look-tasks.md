# Feature spec: The Folia look — Tasks

**Status: built, not yet tried on live data.** No migration. No server action or query changes.

**Visual and layout only, plus shorter ways in.** The look and the layout change. No feature,
data, server action, query or route is added, removed or changed. Every button, menu, filter,
panel and shortcut stays and does what it does today. The only additions are shorter ways in to
existing screens, following Folia's patterns (spec 62 §4.4). Each adds a way in and takes none
away.

**Nothing public changes** (spec 62's list: the wedding site, RSVP, registry, shared boards and plans, day links, sign-in pages, printed sheets).

**Depends on:** spec 62 (the shell and shared parts), spec 1 (lists and the auto-synced
timeline), spec 3 (calendar and board), spec 7 (task preview), spec 45 (no-drag alternatives),
spec 56 (tasks wording and the Who filter).

Tasks in Folia's "My Tasks" layout, carrying everything WEDPLAN's tasks do: several lists with
sections, sub-tasks and notes, smart views (Today, Scheduled, Flagged, All, Assigned to me), due
dates calculated from the wedding date, the Gantt-style Timeline, budget links, plan templates and
CSV export.

## References

| Live, Board (empty) |
| --- |
| ![Tasks board](reference/folia/tasks-board.png) |

There is no populated reference yet. Card design (§3.3) is WEDPLAN's own in spec 62's shared
parts until a screenshot of Folia's cards arrives.

## 1. What was asked

> "Replicate the exact UI but keep my features my own."

## 2. Story

Olivia opens Tasks. The serif title "Tasks" sits on the left. On the right are **Export CSV**,
**New list** and ⋯. Under them on the right is a dark List · Calendar ·
Board · Timeline switcher. She picks Board, which shows three columns in one outer card, Not started · In progress · Done, each
with a coloured dot and a count. She drags a card to In progress, or uses its "Move to…" menu.

## 3. The page

### 3.1 Header (spec 62 §5.2)

- Title "Tasks". Description: "Track your wedding planning tasks and stay organised".
- Actions, today's plus one shorter way in:
  - **Use the countdown**, secondary (P6, spec 62 §4.4). It goes to `/setup/plan`, today's
    175-task countdown page, which previews and generates it. Nothing about that page changes.
    It is hidden once the countdown exists, if the query `/setup/plan` already uses can tell;
    otherwise it always shows.
  - **Export CSV**, secondary.
  - **New list**, primary: today's `NewListForm`, with its templates.
  - Today's ⋯ "More for Tasks", holding List appearance (couple only).
- **View switcher** (spec 62 §5.4, dark variant), right-aligned on its own row under the
  actions. Its segments, each with an icon: **Board** (`/board`), **List** (`/lists`),
  **Calendar** (`/calendar`), **Timeline** (`/timeline`). It replaces today's `TASKS_TABS`
  `SubTabs`. URLs are unchanged.

### 3.2 Which view opens

The sidebar's Tasks entry goes to `/lists` (Today), as now.

### 3.3 Board (`/board`)

- One outer card (spec 62 §5.7) with 24px padding, holding three equal columns 24px apart.
- **Column:** an inner card with a header made of an 8px dot, the name at 16px/600, and the
  count "(3)" in `app-muted`.
  - Not started: `status-grey` dot.
  - In progress: `status-blue` dot.
  - Done: `status-green` dot.
- **Empty column:** a single line of 14px `app-faint` text in the middle. Not started: "No tasks
  yet". In progress: "Drag a task here to start it". Done: "Drag here to mark complete".
- **Card:** `app-surface`, 1px `app-line` border, 10px radius, 12px padding.
  - The title at 14px/500.
  - A meta line at 12px `app-muted`: the list name with the list's colour dot or icon, then
    the due date ("Due 3 Mar", red if overdue), then the assignee's initials as a 20px circle.
  - The card has no left colour border.
  - Clicking it opens the task preview (spec 7). "Move to…" is a ⋯ on the card's top right,
    with the same three choices as today's select under each card (spec 45).
- **Filter:** today's "Every list / per-list" chip row becomes one select in the outer card's
  top left: "All lists ▾".

### 3.4 List (`/lists`)

- The lists sidebar (`ListsSidebar`) stays on the left of the page body as a 240px card. Smart
  views sit at the top as entries with icons and counts, then "My lists" with each list's colour
  dot and open count. The active entry uses the `app-fill` pill, as in the main sidebar.
- The right side is a card holding the chosen view's rows. Each row has a 20px round checkbox,
  the title, and meta in `app-muted` (list, due date, assignee). Sections in a list are 13px/600
  `app-muted` headings with a rule, and section notes sit in a 50% `app-fill` box.
- `/lists/[id]` uses the same layout, with the breadcrumb **Home › Tasks › Venue & suppliers**.
- The Who filter (All only) sits in the card's top right as a small select.

### 3.5 Calendar and Timeline

- **Calendar:** a month grid inside one card. Day headers are 12px `app-muted`. Today's cell has
  an `app-primary` circle behind its number. Task chips are 12px rounded pills in the list's
  colour at 15% with the title. Month navigation is "‹ November 2026 ›" in the card's top left,
  in the same style as the run sheet's date navigator (spec 66).
- **Timeline:** the Gantt-style view keeps its behaviour. It goes inside a card with spec 62's
  type and colours. Bars take the list colour, and today's line is `app-primary`.

### 3.7 Phone

Spec 68 sets the phone layout. On this screen, the view switcher is a full-width segmented
control under the title, **New list** is the round + in the title bar, and board columns stack
vertically.

### 3.8 Every control in Tasks today, and where it is

| Control today | Where it is |
| --- | --- |
| List · Calendar · Board · Timeline tabs | The view switcher (§3.1), same four, same URLs |
| Lists sidebar (smart views, lists, open counts, reorder) | §3.4, all kept |
| Who filter (All) | §3.4, top right of the list card |
| Export CSV | Header (§3.1) |
| New list, with templates | Header (§3.1) |
| More for Tasks → List appearance | Header ⋯ (§3.1) |
| Smart view rows, quick-add, sections, notes, sub-tasks | §3.4, all kept |
| Board: Every list / per-list chips | §3.3, the same choices as an "All lists ▾" select |
| Board: drag between columns, and Move to… under each card | §3.3, drag and the same Move to… choices on the card's ⋯ |
| Task preview on click (board, calendar, timeline) | Kept |
| Calendar and Timeline controls | §3.5, all kept |
| `/lists/[id]`: every control on a list | Kept, restyled |

## 4. Not in this spec

- Any change to what tasks can do. Every view, filter, export, template and edit stays.

- Folia's "starter tasks" content. WEDPLAN's own plan templates are used.
- Renaming WEDPLAN's statuses to Folia's "Planned".

## 5. Build order

1. Header and switcher.
3. Board restyle, the card ⋯ "Move to…", and the list select.
4. List view restyle (sidebar card, rows, sections).
5. Calendar and Timeline restyle.
7. Phone.

## 6. Test plan

- Every existing lists, board and calendar unit test passes unchanged.
- Headless Chromium at 1366×1024 with sample data: the board against the reference, and each
  view switches by URL.
- Keyboard: a card moves column through ⋯ → Move to… with no mouse.
- The screenshot sweep (spec 62 §5.16) before and after; every control in §3.8 checked.
- Dragging a card animates as spec 62 §5.14 says; Move to… works by keyboard.
- typecheck, test, build.

## 7. Decisions

- Folia's Tasks opens on Board. WEDPLAN's keeps opening on Today.

- The board columns keep WEDPLAN's names: Not started · In progress · Done.

No open questions.

## Build status

Built on branch `claude/magical-franklin-bjmxvi` (session 67). Verified: typecheck, unit tests, `npm run build`, the public-page sweep (no differences), and headless Chromium on scratch pages with stub data. Not verified: a signed-in planner page on live data, a real phone, Safari.

Built: header and switcher, Use the countdown (always shown), Board with the list select and the card's ⋯ Move to…, list sidebar card, round checkboxes, calendar and timeline restyle. Not built: task preview on board cards, smart-view icons and counts.
