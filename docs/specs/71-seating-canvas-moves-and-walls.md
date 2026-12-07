# Feature spec: Moving things on the seating plan, adding walls and items, and seating chair to chair

**Status: §3, §5 and §6 built. §4 is open: it needs what the planner sees on the live site.**
No migration. Needs migration `0062` applied to live (§5).

**Depends on:** spec 59 (focus mode, the Library, the drawing tools), spec 60 (one write per
selection, a move from a stale position refused whole).

## 1. What was reported

Verbatim from the planner:

| # | Report |
| --- | --- |
| R1 | "On the left-hand side, you've got all the items that you can add in, but you can't actually add any of the items." |
| R2 | "You can't move it around." |
| R3 | "What I want to do is add a wall. I can't even add a wall." |
| R4 | "How do I remove people from where I've set them? Or when I click and then I want to move them somewhere to another chair. It's not really as fluid." |
| R5 | "I want to be able to play and seat someone here and change it up and seat someone somewhere else, and I can just kind of click, click, click from chair to chair." |

## 2. What happens on the Room view

- **Walls** are drawn with the **Walls** tool: the Walls tile under **Building** at the top of the
  Library, the Walls button on the bottom toolbar, or W. Click the plan to start, click each corner, then double-click or press
  Enter to finish. Clicking the first corner closes the room. Each finished run is one save
  (`saveSeatingDrawing`) and one undo step.
- **Library items** go down two ways: drag a tile onto the plan, or click a tile and then click
  the plan (Stamp, as many as you like, Esc to stop). A table is saved with `createSeatingTable`,
  furniture and décor with `createSeatingFixture`. The new item appears once the server's copy
  arrives; nothing is drawn ahead of it.
- **Moving** (drag, Align, Space evenly, Grid, Turn 90°, turning a group) is one call to
  `moveSeatingItems` for the whole selection. Each item says where it started. The database
  function `seating_apply_items` refuses the whole move if any item's stored position differs
  from that starting point (spec 60 E.2), and the screen then shows the saved plan.

## 3. The fault fixed: every move was sent "from" where it was going

`commitMoves` in `src/components/seating/room-view.tsx` worked out each item's starting point
inside the save, which waits in a queue behind `captureSeatingState` (for undo). By the time it
ran, the screen already showed the item in its new place, so it sent the destination as the
starting point. The database's stored position never matched it, so `seating_apply_items`
refused every such move as stale. The item snapped back with "Someone changed this plan while you
were working. Nothing was changed."

Affected: dragging tables and furniture, Align, Space evenly, Arrange in a grid, Turn 90° from the
menu, and Turn 90° as a group. Unaffected, because they already passed their starting points:
arrow-key nudges, R to turn, the rotate handle, turning a formation by its handle, and resize.

**Fix:** `commitMoves` builds the items, starting points included, before the save is queued, in
the same tick as the caller's `applyMoves`. The screen's copy hasn't re-rendered yet, so it still
holds where each item was. One file, no change to the action or the database.

## 4. Open: adding items and walls on the live site (R1, R3)

In headless Chromium with the real `SeatingScreen`, sample data and the saves stubbed, at 1440 px
with a mouse and as an iPad Pro 11 in landscape with taps, these all reached the server action
with the right arguments: drawing a three-corner wall, clicking a Library tile then the plan, and
dragging a Library tile onto the plan. So on the live site the failure is in the save, which no
session can see.

Two causes the code allows, neither checked against live:

- **Migration `0062` not applied** (HANDOFF lists it as written, not applied). Every move and
  resize goes through `seating_apply_items`, which `0062` adds; without it every move fails with
  a "could not find the function" message. It does not explain adding.
- **No room row for the layout.** The drawing tools save nothing when the layout has no
  `seating_spaces` row (`commit` returns early), so a wall shows until the next reload and is
  gone. Adding a table or item fails with "That room isn't part of this layout".

**Question for the planner:** when adding a wall or a Library item fails, does a red message
appear, and what does it say? Is `0062` applied to live?

## 5. A Walls tile in the Library

The Library opens with a **Building** section holding one tile, **Walls**. It is not a stamp and
can't be dragged: clicking it turns the Walls tool on (pressed, like the toolbar's Walls button),
clicking it again or pressing Esc turns it off. While it is on, a line under the tile says how to
draw and has a Stop link. A search shows the tile only when "walls" contains the search text. The
tile is in the Library wherever the Library appears: the full-window rail and the seating page's
Library tab.

## 6. Seating chair to chair on the plan (R4, R5)

On the Room canvas a tap on a chair does this (`chairTap` in `src/lib/seating/moves.ts`):

| Nobody in hand | Someone in hand |
| --- | --- |
| A taken chair picks that guest up. | An empty chair seats them there. |
| An empty chair, or the table off its chairs, is a tap on the table (select it, or drag it). | A taken chair swaps the two (spec 70 F3). |
| | Their own chair puts them back down; nothing is saved. |

- A drag that starts on a chair still moves the table; only a click picks a guest up.
- With Shift or Select several on, a tap picks tables, not guests.
- Where the table can't move (a phone, a locked room, Lock item) a tap on a taken chair still
  picks the guest up, as seating is allowed there.
- The "Holding …" bar, in full-window mode and on the seating page, has **Unseat** beside Put
  down while the guest in hand has a seat. It takes them off their table, the same as tapping the
  Not yet seated box.
- A tap that selects the table opens the inspector, which narrows the plan and moves it on screen.
  That is how selecting a table already works; not changed.



- **Built:** §3, in `src/components/seating/room-view.tsx` (`commitMoves`); §5, in
  `src/components/seating/library-panel.tsx`; §6, in `room-view.tsx` (`pickFromChair`), `moves.ts`
  (`occupantOf`, `chairTap`), and the held bars in `focus-shell.tsx` and `seating-screen.tsx`.
- **Verified:** typecheck; 2056 unit tests (4 new for §6); `npm run build`; headless Chromium on the real `SeatingScreen` bundled
  with esbuild (server actions, router and links stubbed; the harness lived in the scratchpad):
  a table dragged from (600, 500) now sends `from: {x: 600, y: 500}`, and before the fix it sent
  its destination. An idle Room view ran 0 ms of script over 3 s. The Walls tile, in full-window mode and
  on the seating page's Library tab, turned the tool on, a three-corner wall reached
  `saveSeatingDrawing`, and Esc turned it off. §6, with two guests seated: tap Ann's chair →
  holding Ann; an empty chair → `assignGuests(…, 4)`; Ann's chair → held; Ben's chair → swap;
  Ann's chair twice → picked up then put down, no write; Ben's chair → Unseat →
  `assignGuests(…, null)`. A drag starting on a chair moved the table and held nobody. Unseat
  also worked on the seating page. Idle 0 ms.
- **Not verified:** the SQL suite (no SQL changed), any write against a database,
  the live site, a real iPad or trackpad, Safari.
