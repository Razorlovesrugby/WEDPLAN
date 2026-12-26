# Feature spec: Seating, from scratch

**Status: built 2026-12-26 (session 70), on `claude/gifted-knuth-ac31sl`; `0066` not applied. See Build status.**

**Depends on:** spec 74 (remove the old seating completely: code, tables, data). This is built after it, on a
database with no seating left. **Replaces:** spec 73 (a rebuild on the old tables), dropped.
**Migration:** one, `0066_seating.sql` (after spec 74's `0065`): three new tables, one small function.

## 1. What was asked

The planner wants the seating plan rebuilt. What was wrong with the old one, in their words: it caused
`seating_stale` errors, it was very hard to use, and it was overbuilt. They plan on an iPad (Chrome, trackpad).
The old data is not wanted (spec 74), so this starts empty.

## 2. Story

> **As the couple or their planner**, **I want** to put each guest on a chair at a table and lay the tables out in the
> room, on an iPad, in as few taps as possible, **so that** the plan is done and correct for the day.

## 3. Rules this design keeps (each is a past fault)

- **No polling, no retry, no write queue.** The old screen reloaded every 15 s and captured the whole plan before and
  after every edit; something outside the app sent a refused call once a second for over a week.
- **No stale-position check.** Last write wins; the one real clash (two guests on one chair) is caught by a unique
  index, not by comparing positions.
- **Small on purpose.** Target: under 2,000 lines of UI, three tables, six server actions. A feature not in §4 is
  not in the build.
- **Spec 70's rules:** a component that writes to a context depends on the setter; every provider value is memoised;
  done only after a real browser has let the page sit idle with no script running.

## 4. Behaviour

### 4.1 Where

- **Seating** in the sidebar opens `/seating`, the plan for the wedding's main event. A small event picker switches
  to another event's plan, `/events/[id]/seating`.
- A plan exists once someone opens it: the first visit makes an empty 20 m × 15 m room.

### 4.2 Two views of one plan

- **Guests view** (the default on a phone, and a toggle on the iPad and desktop):
  - Left: unseated guests, grouped by household, with a search box and a count ("38 to seat").
  - Right: one card per table, its chairs listed in order, each with a name or "empty".
- **Room view:**
  - The room drawn to scale, tables as circles or rectangles with their chairs around them, a name in each
    taken chair (first name, shortened to fit).
  - The unseated list as a panel on the left that can be closed.
- The chosen view is remembered on the device.

### 4.3 Seating (both views)

| To | Do |
| --- | --- |
| Seat a guest | tap the guest, tap an empty chair. A table card or table takes its first empty chair. |
| Seat a household | tap the household's name, tap a table: its guests take the empty chairs in order. If they don't fit, nobody moves and a message says how many chairs are free. |
| Move | tap a seated guest, tap another chair. |
| Swap | tap a seated guest, tap a taken chair: the two change places. |
| Unseat | tap a seated guest, tap **Unseat** (or drag them back to the list). |
| Cancel | tap the selected guest again, tap empty floor, or Esc. |

- The selected guest is highlighted, and a bar at the bottom says "Seating Sam Jones: tap a chair" with a Cancel.
- Guests who have declined every invitation to this event are not listed (Q4). Soft-deleted guests are never shown,
  and their chairs count as empty.

### 4.4 Laying out the room (Room view)

- **Add table:** round, rectangle or long; a label (defaults to the next number) and a chair count (1 to 30).
  It appears in the middle of the visible room.
- **Move:** press and drag. Saved once, on release.
- **Edit:** tap a table: a small panel with label, shape, chair count, turn 15° left or right, delete.
  Lowering the chair count below the number seated is refused with a message. Deleting a table with guests asks
  first, then unseats them.
- **Room size:** width and depth in metres, in the panel when nothing is selected.
- **Pan:** two-finger scroll. **Zoom:** pinch, or Ctrl + scroll. **Fit:** a button that shows the whole room.
- Nothing else is drawn: no walls, stage, bar, dance floor, images or styles (Q3).

### 4.5 Saving

- Every action shows at once, then sends **one** server action.
- On failure the screen puts things back and says what failed. No retry.
- A small mark says "Saving…" or "Saved".
- A write does not reload the page.

### 4.6 Other people's changes

- The plan reloads when the tab becomes visible again, and from a **Refresh** button. No timer.
- Seating someone on a chair that someone else has just filled fails on the unique index: "That chair was just
  taken." The plan then reloads once.

### 4.7 Undo

- **Cmd+Z / Ctrl+Z** undoes the last action only, by sending its opposite (seat ↔ unseat, move back, swap back, table
  back to where it was). No redo. Deleting a table is not undoable; it asks first.

### 4.8 iPad and trackpad (the planner's device)

- One Pointer Events path for finger, trackpad and pencil; the canvas sets `touch-action: none`.
- A trackpad pinch in iPad Chrome arrives as WebKit gesture events, not Ctrl + wheel, so both are handled.
- Tap targets are at least 44 px at the default zoom.
- **Not done until the planner** seats a household, swaps two guests and drags a table on their iPad.

## 5. Data (`0066_seating.sql`)

| Table | Columns | Notes |
| --- | --- | --- |
| `seat_rooms` | `wedding_id`, `event_id` (primary key), `width_cm`, `depth_cm`, timestamps | one per event; sizes 300 to 20,000 cm |
| `seat_tables` | `id`, `wedding_id`, `event_id`, `label`, `shape` (`round`, `rect`, `long`), `chairs` (1 to 30), `x_cm`, `y_cm`, `rotation_deg`, `sort_order`, timestamps | deleted outright; its guests' rows go with it |
| `seat_guests` | `wedding_id`, `event_id`, `guest_id`, `table_id`, `chair` (0 to `chairs` − 1), timestamps | one row per seated guest: unique `(event_id, guest_id)`; unique `(table_id, chair)`, deferrable, so a swap can pass through a moment with two guests on one chair |

- `wedding_id`, foreign keys on `(…, wedding_id)` and RLS on all three, added to `tenant_tables` with the policy loop
  from `0002` (see `supabase/migrations/README.md`).
- **`seat_swap(a uuid, b uuid, event uuid)`**: the only function, security invoker, two updates in one transaction.
  Every other write is a single statement.
- A `seat_guests` row is a placement, not guest data: unseating deletes it. The guest row is never touched.
- Seating a guest is an upsert on `(event_id, guest_id)`; per CLAUDE.md, that `onConflict` is tested in the SQL suite.

## 6. Code

- `src/server/queries/seating.ts`: one `cache()`-wrapped read of the room, tables, placements and the event's guests.
  At most 4 Supabase calls.
- `src/server/actions/seating.ts`: `seatGuests`, `unseatGuests`, `swapGuests`, `saveTable` (add or edit, including
  move), `deleteTable`, `setRoomSize`. Each returns `ActionResult` and checks `error`.
- `src/lib/seating/`: pure, unit-tested: free chairs, household fit, chair positions around each shape, undo
  opposites, pan and zoom maths.
- `src/components/seating/`: the screen, the two views, the table panel. State in one component with `useReducer`;
  no context unless two distant parts need it.

## 7. Not in this spec (each a later spec, if wanted)

Wedding-day use (spec 53 Part I), guests seeing their table after a reveal date, share links for suppliers, print,
CSV export, walls and fixtures, table styles and colours, seating rules (keep apart, keep together), meals per seat,
draft layouts, more than one room per event, background images.

## 8. Done means

- `npm run typecheck`, `npm test`, `npm run build`, `./scripts/verify-migrations.sh` (tests for RLS, the upsert, the
  chair index and `seat_swap`).
- Headless Chromium on the real screen with sample data: every action in §4.3 and §4.4; an idle page for 30 s runs no
  script and sends no request; one request per action.
- The planner's iPad check (§4.8). Until then: "browser-tested", not "verified".

## 9. Open questions

1. **Order:** build spec 74 (remove everything) first and then this (recommended), or build this first and remove the
   old seating in the same change?
2. **Both views**, or only one? (Recommended: both, Guests view as the default.)
3. **Anything from §7 needed in the first build?** The most likely: print, and guests seeing their table.
4. **Who is listed to seat:** guests invited to this event who haven't declined (recommended), or every guest?
5. **Chair limit 30 per table:** enough? (Long tables for 40 or more?)
6. **Wedding day:** will anyone change seating on the day itself? If yes, the Refresh button is the only way to see
   others' changes, by design.

## Build status (2026-12-26, session 70)

- **Answers used** ("build both specs", no answers, so the recommendations): Q1 spec 74 first, in the same branch; Q2
  both views, Guests view the default (a tablet remembers the last view); Q3 nothing from §7; Q4 invited and not
  declined, plus anyone already seated; Q5 30 chairs; Q6 Refresh only.
- **Which events:** those with `has_seating` on (spec 74 keeps the column). `/seating` goes to the main one, else the
  first; an event with it off shows a notice.
- **No write on read:** an event with no `seat_rooms` row is drawn at 20 × 15 m; the row is written only when the
  room size is saved.
- **A soft-deleted guest's chair** reads as empty, and seating someone on it removes the old row first.
- **Files:** `src/lib/seating/plan.ts` (+ tests), `src/server/queries/seating.ts`, `src/server/actions/seating.ts`
  (`placeGuests` covers seat, move and unseat; `swapGuests`, `saveTable`, `deleteTable`, `setRoomSize`,
  `reloadSeatPlan`), `src/components/seating/` (4 files), two pages. About 1,530 lines in all.
- **New tables** get the id from the screen (`crypto.randomUUID()`), so a table can be used before the save returns.
- **Verified:** typecheck, unit tests, SQL suite (test 41, 23 assertions), build, and headless Chromium on the real
  `SeatingScreen` with the server actions stubbed (seat, household, swap, undo, unseat, a refused write reloads once
  with no retry, add and edit a table, drag saves once on release, wheel zoom and pan, 30 s idle: 0 ms script and no
  calls, phone width with no sideways scroll). **Not verified:** against Supabase, the real page, or the iPad
  (trackpad pinch through WebKit gesture events is coded but untested).
