# Feature spec: Seating by clicking a chair in the room

**Status: answered 2026-12-18; not built. Nothing is built until the planner says "build it".**

**Depends on:** spec 57 (the venue designer), spec 59 and 60 (the canvas), spec 70 F3 (a held guest goes on the chair
tapped), spec 53 (undo through whole-plan state), spec 65 (chair look). All built. **No migration:** `assignGuests`
already takes a table and a seat index, and unseating is `assignGuests(…, null, …)`.

## Answered: 2026-12-18

Remove the Tables view · Keep going is on · Seat all takes the nearest free chairs · Select several goes · per-seat meal
editing goes (not needed) · the picker suggests related guests first · a Seating mode toggle is added, off by default · phones get a
bottom-sheet picker.

## 1. What was asked

Seating a guest takes about 20 clicks: open the table, pick the person, pick a seat, close the pop-up. Removing someone
takes about the same: open the table, pick their name, close, click the box that empties the seat. Building the room
(tables, chairs) is fine and stays. The seating step should happen on the room itself: click a chair, choose a person.

## 2. Story

> **As the couple or their planner**, **I want** to click any chair in the room and pick who sits there, and to click an
> occupied chair to take them off, **so that** seating the whole guest list never means opening a table.

## 3. Behaviour

### 3.1 Seat someone: two clicks

- Clicking an **empty chair** in the Room view opens a small **seat picker** beside that chair. It is a search box
  (focused, so typing starts at once) over the list of unseated guests, households grouped. With the search
  empty, a **Suggested** group comes first: unseated guests who share a household, then a tag or side, with someone
  already at that table. The rest follow in the guests panel's order.
- Clicking a name seats them on that chair and closes the picker. That is the whole flow: chair, name.
- With the search box focused: ↑ ↓ move through the list, Enter seats, Esc closes.
- A household row also offers **Seat all N**: the guests take the chosen chair and the nearest free chairs on that
  table, as far as the table has room; whoever does not fit stays unseated and the picker says so.
- Whoever is listed is the same set the guests panel lists today (said yes; "or hasn't answered" if the existing toggle
  is on). A guest who needs no chair (a baby on a lap) is not listed.
- **Keep going:** after seating someone the picker moves on to the next empty chair on the same table (a ring shows
  which), search cleared, so a table of ten is ten names and no chair clicks. Esc or a click elsewhere stops.

### 3.2 Take someone off: two clicks, or one key

- Clicking an **occupied chair** opens the same popover, showing the guest (name, household, dietary marks,
  table and chair), with **Take off seat** and **Move to another chair** (§3.3).
- **Take off seat** unseats them (they return to the unseated list). With the chair focused or just clicked, **Delete**
  or **Backspace** does the same.
- One undo step per action (spec 53).

### 3.3 Move or swap

- **Move to another chair:** the guest is picked up (the existing "held" state, shown as a chip at the top of the
  canvas); clicking any empty chair puts them there, clicking an occupied chair swaps the two, Esc puts them back.
- **Drag from the guests panel onto a chair** seats them there; dropping on a table's body still takes its next free
  chair. Dragging a seated chair's guest onto another chair moves or swaps.
- A reserved or blocked chair refuses with a message and the guest stays held (as spec 70 F3 does).

### 3.4 What a click means on a table

- A **click** (no drag) on a chair is always a seating action, whatever else is selected. A **drag** that starts on a
  chair or the table body moves the table, as today, unless the table is held still (Lock item), the room is locked,
  or Seating mode is on (§3.8).
- A click on the **table body** selects the table (inspector as today). **Double-click** the table, or Enter with it
  selected, opens the inspector's Seats tab.
- Locking the room or a table stops moving things, never seating guests (as today).
- Right-click, or long-press on touch, a chair: **Block this chair** / **Unblock**, and **Reserve** where it applies.

### 3.5 Seeing who sits where

- Seated chairs show **initials**; names beside the chair when zoomed in (the existing "Names on chairs" setting,
  default on). Hovering a chair shows the full name, household and table.
- A table shows `seated / capacity` on its label. Over capacity, short of the capacity, or a spec 57 warning (separated
  pair seated together, wheelchair chair, highchair) shows as the table's existing warning mark.
- The guests panel keeps its search and count, and highlights a guest on the plan when hovered or selected (existing
  `focusGuest`).

### 3.6 What goes

- The **table pop-up (table drawer)** is removed. Table settings (label, shape, capacity, reserved seats, style, notes)
  live in the room's right-hand inspector, which already has them.
- **Per-seat meal and dietary editing** (the pop-up's course and meal controls) is removed, not moved. Guests' own
  meal answers and the Food panel are untouched.
- The **Tables view** (the grid of table cards) and its Tables / Room switch are removed: the Room view is the only
  seating screen.
- **Select several** and **Seat selected at…** in the guests panel go: seating several is chair-by-chair with Keep
  going, or Seat all for a household.
- Spec 70 F3's "hold, then tap a chair" stays only as the Move step in §3.3.

### 3.7 Phones and small windows

Below tablet width the room is view-and-seat only (spec 57 Part A). Tapping a chair opens the same picker as a bottom
sheet; the room's building tools stay hidden.

### 3.8 Seating mode

A **Seating mode** switch on the canvas toolbar. On: tables, fixtures and décor cannot be picked up, resized or turned,
so a drag on a chair pans the view; chairs seat as in §3.1. Off: §3.4 as written. Off by default; remembered per device. Lock room still binds everyone; Seating mode is a personal safety catch and changes nothing for anyone else.

## 4. Where it goes in the code

- `src/components/seating/room-view.tsx`: a chair becomes its own hit target (today the whole table group takes the
  pointer); a click with no movement past the existing drag threshold opens the picker, otherwise the table moves.
- New `src/components/seating/seat-picker.tsx` (popover, search, list, Keep going) using the existing `ui/popover`.
- New `src/lib/seating/seat-picker.ts`, pure and unit tested: the ordered candidate list for a search, Seat all
  placement over the free chairs, and the next empty chair after a seat. Not inline in a component.
- `seating-state.tsx`: `move()` already seats to a chair, swaps and unseats; a `seatMany(ids, tableId, fromChair)` is
  added only if Seat all needs one write rather than several (one undo step either way).
- `table-drawer.tsx` and `tables-grid.tsx` removed, with the Tables / Room switch in `seating-screen.tsx`; `setSeatFood`'s
  caller goes (the action stays unless nothing else uses it).
- The canvas toolbar gets the Seating mode switch; the pointer handlers in `room-view.tsx` read it with `locked`.
- `tray.tsx`: the Select several block and the "Seat at…" menu removed.

## 5. Verification when built

- Unit tests for the new `src/lib/seating/seat-picker.ts`; typecheck, the full test suite and `npm run build`.
- Headless Chromium on the real `SeatingScreen` with sample data: the click counts in §6 measured by script, a
  table dragged by a chair still moves, a table held still still takes guests, and an **idle-time check** that no script
  is running after the page sits (CLAUDE.md; spec 70).
- Not verifiable by a session: live Supabase, a real phone or iPad. Said plainly in the build status.

## 6. Click counts

| Task | Today | After |
| --- | --- | --- |
| Seat one guest | about 20 | 2 (chair, name); 1 more per guest at the same table with Keep going |
| Seat a household of 4 | about 20+ | 2 (chair, Seat all) |
| Take a guest off | about 5 | 2 (chair, Take off seat), or chair then Delete |
| Move a guest | about 6 | 3 (chair, Move, new chair) |
