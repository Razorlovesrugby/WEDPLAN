# Feature spec: Seating, rebuilt

**Status: replaced by specs 74 (remove seating completely) and 75 (seating, from scratch), 2026-12-26. Not built and not to be built.**

**Replaces:** the seating UI of specs 33, 53, 57, 59, 60, 65 and 71 (`src/components/seating/`, about 12,000 lines).
**Depends on:** spec 72 (database CPU saturation; currently filed as `71-database-cpu-saturation.md`).
**Migration:** none needed for the core rebuild (§6). One optional migration retires `seating_apply_items` (§6.3).

## Answered: 2026-12-26

Q1 (what doesn't work): it causes `seating_stale` errors, it is very hard to use, and it is overbuilt. This backs the
cut in §4.3 and §8: the first cut keeps only tables, chairs and seating guests.

## 1. What was asked

The planner's words: the seating plan "actually doesn't work", and the database CPU problem. They want it rebuilt
from scratch. They use an iPad with Chrome and a trackpad.

The faults named: it shows `seating_stale` errors, it is very hard to use, and it is overbuilt. The rebuild is
small enough to work on that iPad, has no stale check for an edit to trip, and adds close to zero database load.

The `seating_stale` errors have two possible sources, and the rebuild deals with both: the screen's own edits racing
its 15 s reload and undo captures (gone: §4.4 to §4.6), and the unknown outside caller using the planner's session
(refused outright once `seating_apply_items` is revoked: §6.3). Revoking stops the errors, not the caller; finding
it stays with spec 72.

## 2. Story

> **As the couple or their planner**, **I want** a seating screen that loads fast, lets me put each guest at a table
> and a chair, and lets me lay out tables in the room on an iPad, **so that** the plan is done and correct for the day,
> without the database straining.

## 3. Why the current screen loads the database (from the code, not measured on live)

These are facts about the code. None has been measured against the live project; spec 72 covers that.

- **Every open seating tab re-runs the whole page every 15 seconds** (`seating-state.tsx`, `setInterval` with
  `router.refresh()`). The page's query (`src/server/queries/seating.ts`) makes about 35 Supabase calls. One tab left
  visible on an iPad all day is about 200,000 queries a day (the poll pauses while the tab is hidden).
- **Every edit is three server calls plus a full page reload:** a whole-plan capture before the write, the write, a
  whole-plan capture after it (for undo), then `router.refresh()` (another ~35 queries).
- **Undo and redo restore the whole plan** from a captured payload, checked against a hash.
- **`seating_apply_items` refuses a stale start position** (`seating_stale`). Something outside the repo calls it
  about once a second with the planner's session (migration 0063's detail: `user_agent=node`, AWS Dublin). The rebuild
  cannot fix a caller it does not control; §6.3 shuts the door on it.

## 4. Behaviour

### 4.1 One screen, two views

- `/events/[id]/seating` keeps its address. `/seating` keeps sending the planner to the main event's plan.
- **Guests view (default):** the unseated guests on the left, grouped by household, with search. The tables on the
  right as cards, each listing its chairs in order (name or "empty"). Works with no canvas at all.
- **Room view:** the room drawn as one SVG at the plan's size, tables at their saved positions with their chairs.
  The same seat and unseat actions as the Guests view.
- A toggle switches between them. The chosen view is remembered per device (`localStorage`).

### 4.2 Seat, move, unseat (both views)

- **Seat:** tap a guest, then tap an empty chair (or a table card, which takes its first free chair). Two taps.
- **Move:** tap a seated guest, then tap another chair. A taken chair swaps the two guests.
- **Unseat:** tap a seated guest, then **Unseat**. They go back to the unseated list.
- **Household:** tapping a household's name selects all its unseated guests; tapping a table seats them on its free
  chairs in order. If they don't fit, nobody moves and a message says how many chairs are free.
- **Reserved chairs** (`reserved_seats`) can't take a guest; tapping one says why.

### 4.3 Laying out the room (Room view)

- **Add table:** round, rectangle or long, with a label and a chair count (1 to 60). It appears in the middle of the
  visible room.
- **Move a table:** press and drag, with Pointer Events (one code path for trackpad, mouse, finger and pencil). The
  new position is saved once, on release. Nothing is sent while dragging.
- **Edit or delete a table:** tap the table, then a small panel: label, shape, chair count, reserved chairs, rotate
  by 15°, delete. Deleting a table with guests asks first and unseats them.
- **Pan and zoom:** two-finger scroll pans; pinch or Ctrl+scroll zooms; a "Fit" button shows the whole room.
- **Room size** is set in the panel when no table is selected.
- Not in this spec: fixtures (stage, bar, dance floor), walls, marquees, custom items, table styles, item counts,
  background images, layouts beyond the live one, spaces. See §8 and Q3.

### 4.4 Saving

- Every action updates the screen at once, then sends **one** server action.
- If it fails, the screen goes back to how it was and a message says what failed. **No retry. Ever.** The planner
  repeats the action if they want it.
- A small "Saving…" / "Saved" mark shows whether anything is in flight.
- After a write the screen does **not** reload the page. It keeps its own state; the server's answer is enough.

### 4.5 Seeing other people's changes

- **No timer.** The screen does not poll.
- It reloads its data when the tab becomes visible again after being hidden, and from a **Refresh** button.
- Two people editing at once: the last write wins per guest and per table. Seating a guest on a chair someone else
  just filled fails on the database's one-guest-per-chair rule (§6.2) and says "That chair was just taken"; the
  screen then reloads once.
- Live arrivals on the wedding day (spec 53 Part I) see Q4.

### 4.6 Undo

- **Undo the last action only**, by sending the opposite action (seat ↔ unseat, move back, table back to where it
  was). No whole-plan captures, no hash, no redo. Cmd+Z / Ctrl+Z, never while typing.
- Deleting a table is not undoable; it asks first instead.

## 5. What keeps working, unchanged

These read the same tables the rebuild writes (§6.1), so they need no change beyond a check that they still render:

| Reader | Where |
| --- | --- |
| Guest sees their table after `reveal_at` | `src/server/queries/seating-public.ts`, `site-render.ts` |
| View-only share link with passcode | `/p/[token]`, `/p/[token]/print`, `src/server/seating-share.ts` |
| Day-link seating module | `src/components/day-link/seating-module-screen.tsx` |
| Day master | `src/server/queries/day-master.ts` |
| Print | `/events/[id]/seating/print` |
| CSV export | `/api/export/seating` |
| Guest and vendor pages' seating section | `guests/[id]`, `vendors/[id]` |

If any of these draws fixtures, marquees or custom items today, it keeps drawing what is saved; the rebuild just
stops editing them (Q3).

## 6. Data

### 6.1 Kept and written

`seating_plans` (room size, `reveal_at`), `seating_layouts` (the live layout only), `seating_tables`,
`seat_assignments` (`guest_id`, `layout_id`, `table_id`, `seat_index`). Every existing assignment, share link and
reveal date stays exactly as it is. **No backfill, no data change.**

### 6.2 Server

- `src/server/actions/seating.ts` is replaced by a short set of actions, each one statement, each returning
  `ActionResult`, each checking `error`: `seatGuests`, `unseatGuests`, `swapGuests`, `addTable`, `updateTable`,
  `moveTable`, `deleteTable`, `setRoomSize`.
- `swapGuests` and multi-guest seating need one transaction: a small SQL function, or plain statements if the
  one-guest-per-chair rule can be kept without one (to check at build: whether a unique index on
  `(layout_id, table_id, seat_index)` exists; if not, adding it is a migration and needs a duplicate check on live
  first).
- `src/server/queries/seating.ts` is replaced by one `cache()`-wrapped read: the plan, its live layout, tables,
  assignments and the guest list for the event. Target: at most 5 Supabase calls.
- Pure logic (free chairs, household fits, swap, chair positions around a shape) goes in `src/lib/seating/`, with
  unit tests. Existing pure functions are reused where they fit.

### 6.3 Retiring the old write path (optional migration)

Once the new screen ships, nothing in the app calls `seating_apply_items`. A migration then revokes `execute` on it
from `authenticated` (not dropped, so it can be restored). The unknown once-a-second caller gets "permission denied"
at once, without the function doing any work, and the error log keeps showing it until it is found.

### 6.4 Left alone

`seating_fixtures`, `seating_marquees`, `seating_custom_items`, `seating_table_styles`, `seating_item_counts`,
`seating_rules`, `seating_snapshots`, `seating_spaces`, `seating_checkins`, `seating_chairs_blocked`, draft layouts.
Not dropped, not edited, not read by the new screen. Dropping any of them is a separate spec and needs the planner's
word.

## 7. Done means

- Typecheck, unit tests, SQL suite (if §6.2 or §6.3 adds a migration), build.
- Headless Chromium on the real screen with sample data: seat, move, swap, unseat, add, drag, delete; and an idle
  page left for 30 s runs no script and sends no request.
- Request count: one server call per action; zero while idle.
- **The planner, on the iPad with Chrome and the trackpad**, seats a few guests and moves a table on a test event.
  Until then the screen is "typechecked and browser-tested", not "verified".
- Every reader in §5 still shows the right table for a seated guest.

## 8. Not in this spec

Fixtures, walls, marquees, custom items, table styles and colours, item counts, seating rules, snapshots, draft
layouts, more than one space, background images and calibration, check-ins, blocked chairs, per-seat meals,
"select several" beyond a household. Any of these can come back one at a time after the core works.

## 9. Open questions

1. ~~What exactly doesn't work today?~~ Answered 2026-12-26 (above).
2. **The two views.** Keep both (recommended), or Room view only, or Guests view only?
3. **What from §8 do you use today, on real weddings?** Anything you use stays visible; tell me what must stay
   editable in the first cut.
4. **Wedding day.** Does anyone use seating live on the day (arrivals, moves from day links)? If yes: a Refresh
   button only (recommended), or a 60 s check that reads one "last changed" value and reloads only if it changed?
5. **Undo:** last action only (recommended), or none?
6. **§6.3:** revoke `seating_apply_items` once the new screen ships (recommended)?
7. **Spec 71 (click a chair) and PR #123:** this spec takes over spec 71's two-tap seating. Mark spec 71 as replaced?
8. **The 16 files from the "Seating plan simplification" chat** were never pushed. Anything in them you want kept?
9. **Old code:** delete `src/components/seating/` and the old actions in the same build (recommended, the
   rebuild is not done while both exist), or keep them behind a switch for a week?
