# Feature spec: The Folia look — Guest list

**Status: built, not yet tried on live data.** No migration. No server action or query changes.

**Visual and layout only, plus shorter ways in.** The look and the layout change. No feature,
data, server action, query or route is added, removed or changed. Every button, menu, filter,
panel and shortcut stays and does what it does today. The only additions are shorter ways in to
existing screens, following Folia's patterns (spec 62 §4.4). Each adds a way in and takes none
away.

**Nothing public changes** (spec 62's list: the wedding site, RSVP, registry, shared boards and plans, day links, sign-in pages, printed sheets).

**Depends on:** spec 62 (the shell and shared parts), spec 47 (the guest table, households and
status), spec 48 (the phone guest list), spec 61 (dietary free text).

The guest list in Folia's layout, carrying every WEDPLAN guest feature: households, one reply per
event, cut lines and ranking, tags, save-the-date opens, invite links, dietary needs, exports and
import.

## References

| Live, empty | Demo, populated |
| --- | --- |
| ![Guest list](reference/folia/guest-list.png) | ![Guest list populated](reference/folia/demo-guest-list-populated.png) |

## 1. What was asked

> "Replicate the exact UI but keep my features my own."

## 2. Story

Ray opens Guest list. A serif "Guest list" heads the page, and the buttons sit on the right. Under
that, a card for each event shows a little capsule for every guest, coloured by their reply,
with "96 / 117 coming" under it. He clicks the blue part and the table below narrows to
everyone who hasn't answered. Each row shows the name with the email underneath, a reply per event
as a coloured dot with a dropdown, their tags as purple chips, and "Add address…" in grey where
one is missing.

## 3. The page

### 3.1 Header (spec 62 §5.2)

- Underline tabs above the header (spec 62 §5.5): **Guest list** (`/guests`) · **Ranking**
  (`/guests/rank`). They replace today's `SubTabs`.
- Title "Guest list". Description: "Manage your guests and track RSVPs".
- Actions, left to right:
  - **Gear** (P2, spec 62 §4.4), an icon-only button labelled "Guest list settings". It opens
    the right-hand inspector (spec 44) holding today's **cut lines** (`CutLinePicker`) and
    **capacity** (`CapacityControl`): the same components with the same actions. Changes show on
    Ranking at once, and both also stay on Ranking. Deep link: `/guests?panel=settings`.
  - A joined pair: **Import guest list** (upload icon, to `/guests/import`) | **+ Add
    household** (to `/households/new`).

### 3.2 Reply summary cards

Today's `EventSummary` keeps its content and behaviour: one card per event that asks for
replies, the same four parts, the same counts for the whole wedding, and the same click to
filter. Only the look changes, to Folia's.

- **Layout:** the cards sit in a row that wraps, each at least 320px wide. With one event, the
  single card spans the full width, as Folia's does.
- **Card** (spec 62 §5.7): the event's name at 15px/600 in the top left.
- **Capsule bar:** one 6×18px rounded capsule per guest invited to the event, with a 3px gap,
  wrapping to more rows when needed. Above 300 capsules it becomes one continuous segmented
  bar. Capsules are grouped in today's four parts, in Folia's colours:

  | Part (today's word) | Colour |
  | --- | --- |
  | Coming | `status-green` |
  | Maybe | `status-orange` |
  | No answer | `status-blue` |
  | Not coming | `status-grey` |

- **Under the bar:** today's count ("96 / 117 coming") on the left, in 13px `app-muted`.
- **Legend:** a 14px colour square, the count, then today's word, for each part. It wraps.
- **Clicking a legend item or a bar segment** filters the table exactly as today's card parts do
  (`?event=&rsvp=`). Clicking the active one clears it.

### 3.3 Toolbar

One row, wrapping below 1024px:

1. **Filters**, a secondary pill with a filter icon. It opens a popover holding every field of
   today's `FilterBar`, unchanged. When any are set, it shows a count badge: "Filters · 2". The
   table keeps today's row order.
2. **Search field** (spec 62 §5.6), filling the rest of the row. Placeholder: "Search name,
   email, phone or address".
3. **Columns:** an icon-only button that opens a popover with today's two segmented choices: the
   column set (RSVP · Contact · Catering · Planning · Everything) and rows (Households · One row
   per person).
4. **Export:** a secondary button with a download icon that opens a menu: **Guests (CSV)** and
   **Catering numbers**. Both carry the current filters, as today.

### 3.4 Table (spec 62 §5.11)

The table and its toolbar use the compact density (spec 62 §5.15). The sizes below are the
comfortable ones; compact replaces them on a laptop.

- Header row in `app-fill` at 14px/500 in sentence case (not the current uppercase).
  Columns are a checkbox, Guest, then the chosen view's columns, as today.
- **Guest cell:** the name at 15px/500 `app-ink`, with the email under it at 13px `app-muted`
  (or nothing). Faded, as today, when unable to attend.
- **Reply cell (one per event):** an 8px dot in the §3.2 colour, today's status word at 14px,
  and a chevron. It opens the same choices as today's cell. "invite all ·
  none" stays under each event's header.
- **Tags cell:** each tag is a chip: 12px/500, 9999px radius, 8px side padding, `#7C3AED` text on
  `#F3E8FF` (Folia's Groomsman chip). Tags have no colour of their own, so all tags share this
  one chip style.
- **Contact cell:** an envelope icon with the email truncated.
- **Address cell:** set addresses show the first line, truncated. A missing one shows "Add
  address…" in `app-faint`. Clicking either does what today's cell does.
- **Dietary cell:** the free-text note and tags, as today, with tags as chips. An empty cell
  shows "Add dietary needs…" in `app-faint` and does what today's empty cell does.
- **Rows:** 56px tall (two-line guest cell) on `app-surface`, with `app-line` dividers and 50%
  `app-fill` on hover.
- **Households:** a household row is 48px on `app-panel`. It has a chevron that collapses it,
  the household name at 15px/600 and its size ("4 people") in `app-muted`. Its people sit under
  it with a 24px inset. "Expand all / Collapse all" moves into the Columns popover.
- **Selection:** checking rows shows today's bulk bar as a floating pill fixed 24px above the
  bottom of the panel, centred, with the floating shadow. It holds: "3 selected", Add tag,
  Remove tag, Move to household…, and ×.
- **Footer** (outside the frame): "N households · N guests" on the left. Every row stays on one
  page as today.
- **Empty state** (spec 62 §5.8), centred in the table frame: "No guests yet", then "Start by
  adding your first household.", then **+ Add household**. With filters on, it reads "No guests
  match these filters" with a **Clear filters** link instead.

### 3.5 Ranking (`/guests/rank`)

The same header and tabs. The body keeps its layout, with spec 62's shared parts (cards,
buttons, chips).

### 3.6 Guest and household pages

These open as today (`/guests/[id]`, `/households/[id]`). They take the page header with a
breadcrumb, **Home › Guest list › Ray Smith**, and spec 62's cards and buttons.

### 3.7 Phone

Spec 68 sets the phone layout. On this screen, spec 48's pieces all stay and take the new look:
the household cards, the swipeable summary cards (with the capsules as one continuous bar),
the search field, the Filters button, and the ⋯ holding exports and import.

### 3.8 Every control on the guest list today, and where it is

| Control today | Where it is |
| --- | --- |
| Cut lines and capacity (Ranking) | Kept on Ranking, and also behind the new gear (§3.1) |
| Households · Ranking tabs | Underline tabs (§3.1): "Guest list" · "Ranking", same pages |
| Export guests | Export menu (§3.3) |
| Catering numbers | Export menu (§3.3) |
| Import CSV | Header, "Import guest list" (§3.1) |
| Add household | Header, primary (§3.1) |
| Reply summary cards and their click-to-filter | §3.2, all kept |
| Filter bar, every field | Filters popover (§3.3) |
| Columns: RSVP · Contact · Catering · Planning · Everything | Columns popover (§3.3) |
| Rows: Households · One row per person | Columns popover (§3.3) |
| Expand all / Collapse all | Columns popover (§3.4) |
| "N households · N guests" | Footer (§3.4) |
| Per-event "invite all · none" | Under each event header, as today (§3.4) |
| Every cell's edit (reply, invite, save the date, address, dietary, tags, links menu, inline names) | Kept, restyled (§3.4) |
| Household select, collapse, and per-household links | Kept (§3.4) |
| Bulk bar: tag select, Add tag, Remove tag, Move to household…, Clear selection | Floating bulk bar (§3.4) |
| What the marks mean | Kept, under the table |
| Phone: ⋯ (exports, import), round + | Kept (§3.7) |

## 4. Not in this spec

- Any change to what the guest list can do. Every control, filter, export and edit stays and
  does exactly what it does today; this spec changes where things sit and how they look.

- A single per-guest status replacing per-event replies.
- Meal options or a meal column (spec 61 §4).
- Folia's "Wedding Party" switch and Bridesmaid/Groomsman roles. WEDPLAN uses tags; see open
  question 2.

## 5. Build order

1. Header, tabs, summary cards and toolbar.
2. Table restyle, chips, household rows, floating bulk bar and footer.
3. Phone restyle (spec 68).

## 6. Test plan

- Every existing guest-table, filter and summary unit test passes unchanged.
- Every filter, bulk action, export and reply change still works, clicked through on sample
  data.
- Headless Chromium at 1366×1024 with sample data, compared by eye against both references.
- Headless Chromium at 390×844: no horizontal scroll.
- The screenshot sweep (spec 62 §5.16) before and after; every control in §3.8 checked on the
  after capture.
- Filters, Columns and Export popovers work by keyboard and touch, and every URL filter still
  applies.
- typecheck, test, build.

## 7. Decisions

- Guest and household pages stay their own pages.

No open questions. Folia's couple banner, Wedding Party switch, Sort control and pager are
features WEDPLAN doesn't have, so they are not part of this visual change.

## Build status

Built on branch `claude/magical-franklin-bjmxvi` (session 67). Verified: typecheck, unit tests, `npm run build`, the public-page sweep (no differences), and headless Chromium on scratch pages with stub data. Not verified: a signed-in planner page on live data, a real phone, Safari.

Built: header, gear panel (`?panel=settings`), summary capsules, toolbar (Filters, Search, Columns, Export), table restyle, floating bulk bar, empty states. Differs from the spec: tags keep their own colour (purple only as a fallback); the search placeholder stays "Name, email, household" because search doesn't cover phone or address; the reply cell keeps the shaped marks with the word and a chevron beside them. Not built: the name-over-email guest cell.
