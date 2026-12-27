# Feature spec: Seating, from scratch

**Status: designed with the planner on a clickable mock-up, 2026-12-27, and approved to build ("spec it up, can also build it").
See Build status at the end. §9 changes the U and is not built yet.** Replaces the earlier spec 75, which was not the planner's design.

**Depends on:** spec 74 (the old seating removed). **Migration:** one, `0066_seating.sql`: two tables, two functions
the app or a constraint uses, two triggers.

## 1. What was asked

The planner's words: the last seating chart was overbuilt, caused errors and was hard to use. They want to seat the guests
who have RSVP'd, by clicking; to move and remove them; and to draw tables with seats easily. Drawing tables and
seating people must be separate, "so I don't accidentally move a table when allocating a chair". "Lots of U shaped tables":
a U is three tables joined, and some have people on both sides. One event for now. No walls, spaces or anything else.

Two-step tools that already work this way: zkipster ("Tables & Seats", then "Guest Seating") and Aisle Planner (seats
set per side of a long table).

## 2. Story

> **As the couple or their planner**, **I want** to lay out tables in one step and click guests into chairs in
> another, **so that** the plan is quick to make and nothing moves by accident.

## 3. Behaviour

### 3.1 Where

- **Seating** in the sidebar (The day, after Events) opens `/seating`.
- One plan: the main event if its "Seating plan" switch is on, else the first event with it on. If there is none, the page
  links to Events. There is no event picker.
- Two steps, switched at the top: **Tables** and **Seats**. It opens on Seats if there are tables, else on Tables.

### 3.2 Tables

- **Add:** pick Round, Long or U shape, how many, and seats each. Several at once go in rows under the tables already there.
- **Move:** drag. While a table is selected, a line shows the gap to the nearest table in metres, orange under 0.6 m.
- **Change:** click a table for its panel: name, seats, size, Turn (45°; not for round), Copy, Delete.
- **Long:** seats on each side separately (0 on one side makes a top table), and a seat at each end or not.
- **U shape:** three tables joined (left, top, right), moved and turned as one, with one name. Each of the three has its
  own **outside** and **inside** seat count. "Outside only / Both sides" clears or fills the inside. The top table's
  length and the side tables' length are set separately; the two side tables are the same length.
- **Size:** a table is never smaller than its seats need (60 cm a person); it grows when seats are added.
- Taking away a seat someone sits on, or deleting their table, puts them back on the list and says so.
- The floor is an open grid, 1 square = 1 m. There is no room outline.

### 3.3 Seats

Tables cannot be moved in this step.

| To | Do |
| --- | --- |
| Seat someone | click an empty chair, pick a name (or type and press Enter). It then moves to that table's next empty chair until closed. |
| The other way round | click a name, then a chair (or a table, for its first empty chair). |
| Seat a household | "Seat all 4", then a chair: they take the empty chairs from there on. If they don't fit, nobody moves and it says why. |
| Move | click the person, Move, then a chair. |
| Swap | moving someone onto a taken chair swaps the two. A guest from the list takes the chair, and whoever was there goes back to the list. |
| Remove | click the person, Remove (or press Delete). |

- In the picker, guests whose household is already at that table come first.
- **Who is listed:** guests invited to the event who said yes. The list says how many haven't replied. If the event
  doesn't ask for replies, everyone invited is listed.
- **A seated guest who is no longer coming** (said no, unable to attend, no longer invited, or no longer a yes) keeps
  their chair, shown orange, with the reason. Nothing empties itself.

### 3.4 Both steps

- **Undo** (button, or ⌘Z / Ctrl+Z) steps back through this visit's changes. No redo.
- Pan by dragging the floor or two-finger scroll; zoom with pinch, Ctrl + scroll or the buttons; Fit shows everything.
- On a phone the plan is on top and the panel underneath.

## 4. Rules this keeps (each is a past fault)

- **No polling, no retry, no stale-position check.** Last write wins, and only on what changed.
- Every change, undo included, is one server action carrying only the difference, saved in one transaction. It shows at once.
- If a save fails, the screen says so, reloads the plan from the database once, and clears Undo.
- The plan reloads when the tab becomes visible again, never on a timer.
- Spec 70: no context; an idle page runs no script.

## 5. Data (`0066_seating.sql`)

| Table | Columns | Notes |
| --- | --- | --- |
| `seat_tables` | `id`, `wedding_id`, `event_id`, `label`, `shape` (`round`, `long`, `u`), `sides` (jsonb: seats per side), `length_cm`, `arm_cm` (0 = as small as fits), `x_cm`, `y_cm` (centre), `rotation_deg`, timestamps | |
| `seat_guests` | `wedding_id`, `event_id`, `guest_id`, `table_id`, `side`, `seat` (from 0), timestamps | primary key `(event_id, guest_id)`; unique `(table_id, side, seat)`, deferrable for swaps |

- **Sides:** round `r`; long `a`, `b` and the ends `y`, `z`; U `lo`, `to`, `ro` (outside left, top, right) and `li`, `ti`, `ri`
  (inside). `seat_sides_ok()` checks them.
- **`seat_save(event, change)`** applies one change: delete tables, save tables, unseat, seat. Security invoker, so RLS applies.
- **Triggers:** a guest can't be put on a seat the table doesn't have; a table that loses seats unseats whoever was on them.
- Both tables have `wedding_id`, RLS, planner access (write) and the audit trigger. Seating is a placement, not guest data, so
  unseating deletes the row; the guest is never touched. A soft-deleted guest's chair shows empty and is freed when used.

## 6. Code

- `src/lib/seating/plan.ts`: pure and tested: seat positions, sizes, gaps, U splits, every change to the plan, and the difference
  between two plans.
- `src/server/queries/seating.ts`: one read. `src/server/actions/seating.ts`: `saveSeating`, `reloadSeating`.
- `src/components/seating/`: the screen, the floor, the two panels, the seat pop-up.

## 7. Not in this version

Room outline, walls, fixtures, styles, auto-seating, seating rules, meals per seat, print, export, sharing, guests seeing their
table, more than one event's plan, seats at the open ends of a U.

## 8. Assumed, not yet confirmed by the planner

Offered with the mock-up and not objected to: only "yes" guests are listed; a guest who changes to "no" is flagged, not removed; no
room outline; no print or share; nobody sits at the open ends of a U; a U's two side tables are the same length.

## 9. Revision 1 (2026-12-27): the planner's own layout. Specced, not built

The planner sent a drawing of their layout: two U's facing each other, each to be treated as **three separate tables in a U shape**.
They then said the first version is "just allocating the seating", and measuring "can be a v2". Where this differs from §3 and §5, this wins.

### v1: seating people

- **Add U shape** puts down three tables, already in position: left side, end, right side. Each has its own name and seats.
- **Shape:** the side tables run the full length and the end table fits between them. (Built so far: one table, with the top across the full width.)
- **Seats on each side table:** outside, inside, and one or none on its end at the closed end of the U. Inside seats start clear of the end
  table. **On the end table:** outside, and inside (0 to start with).
- **Together (assumed, not confirmed):** dragging, turning, copying or deleting acts on the whole U. Clicking one of its tables edits that table.
- **No measurements on screen:** the size steppers, the gap line and "1 square = 1 m" go. A table is drawn as long as its seats need.
- Seating people (§3.3) is unchanged. "Seat all" and "next empty chair" stay on the one table that was clicked.

**Data:** shape `u`, its six sides and `arm_cm` go; a U is three `long` rows sharing a `group_id`, each with its `part` (`left`, `end`,
`right`). If `0066` has not been applied to live by then, it is edited in place; if it has, this is a new migration.

### v2: measuring

- **Width per person:** a setting for the plan, any number of cm. The planner uses 49 cm.
- **Real table sizes:** length and width typed in (their tables are 1.8 m and 2.4 m, joined end to end), with the number of people that fit.
- The gap between tables, and the scale, come back.

## Build status

**Built 2026-12-27 (session 71).** Migration `0066` is written and not applied to live; apply it before or with the deploy.

- **SQL suite:** 895 assertions pass, 31 of them in `41_seat_plan.sql`. `verify_migrations_applied.sql`, the bootstrap and the
  restore scripts pass against scratch databases.
- **Typecheck, unit tests (1653, 24 of them for `plan.ts`), build:** pass.
- **Headless Chromium** on the real `SeatingScreen` and `ShellFrame`, server actions faked: seating both ways round, household, swap,
  replace, remove, add, drag, edit, turn, rename, delete, undo, fast picks on a slow connection, and a failed save (put back, one
  request, no retry). Each action sends one request. Dragging in Seats moves no table. Left idle for 12 s: 4 ms of script
  (the measuring itself), no requests. Also at phone size.
- **Not verified:** live Supabase or a signed-in page, Safari, an iPad (trackpad pinch included) or a real phone.
- Messages show in the screen's own strip, not the app's toasts: those stack over the floor and block clicks on it.
