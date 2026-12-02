# Feature spec: The Folia look — the phone and tablet-portrait layout

**Status: built, not yet tried on live data.** No migration. No server action or query changes.

**Visual and layout only, plus shorter ways in.** The look and the layout change. No feature,
data, server action, query or route is added, removed or changed. Every button, menu, filter,
panel and shortcut stays and does what it does today. The only additions are shorter ways in to
existing screens, following Folia's patterns (spec 62 §4.4). Each adds a way in and takes none
away.

**Depends on:**
- spec 62 (tokens and shared parts);
- specs 63–66 (each screen's phone notes point here);
- spec 48 (the phone experience: tab bar, More sheet, phone rules).

**Nothing public changes.** Every page someone reaches without logging in to the planner app
looks and behaves exactly as it does today:
- the wedding site and invitations (`/w`, `/i`);
- RSVP (`/rsvp`) and the registry (`/registry`);
- shared moodboards (`/m`) and shared seating plans (`/p`);
- day links (`/d`) and their modules;
- privacy (`/privacy`);
- sign-in, sign-up and password pages (`/login`, `/start`, `/forgot-password`,
  `/reset-password`, `/auth`);
- Open Graph images;
- every printed sheet (seating print, day-links print, contact sheet).

The planner app on a phone (below `md:`, 768px) and on a tablet in portrait: a layout the Folia
references don't show, because every Folia screenshot is an iPad in landscape. It uses Folia's
visual language from spec 62 (its colours, title serif, pill buttons, chips and cards) and keeps
the structure and everything the phone app does today. **Day links are public and are not
changed.**

## 1. What was asked

> "Let's write a spec 68 regarding a mobile layout and also a layout for the day links." —
> "Ensure no features have changed." — "Do not change any pages or anything public."

## 2. Rules

- **No feature changes, and nothing removed.** Every button, control, action, sheet and module
  stays and keeps what it does. Moving a control behind ⋯ on a phone keeps it one tap away and is
  listed in that screen's spec. Spec 48's
  phone rules stay:
  - 16px inputs;
  - no double-tap zoom;
  - pinch-zoom kept;
  - no page-level sideways scroll;
  - safe-area padding;
  - the More sheet's no-JavaScript fallback at `/menu`.
- **Touch targets** are at least 44 × 44px.
- **Text size follows the phone** (`rem`), and layouts wrap instead of truncating where a
  line holds a name or a time.
- **Checked at** 320, 390 and 430px wide, and at 768 and 1024px for tablets.

## Part A: the planner app on a phone

### A1. The frame

- **Background:** `app-canvas` behind everything. There is no content panel inset on a phone:
  the page runs edge to edge with a 16px side gutter, and cards sit on the canvas.
- **Title bar:** pinned to the top with a frosted `app-surface` at 80% and a hairline
  `app-line` bottom edge, padded for the status bar, as spec 48 has it.
  - **Top-level pages:** the left holds the wedding name at 15px/600 over the countdown at
    12px `app-muted` (spec 48). The right holds Search (magnifying glass) and the account
    circle.
  - **Under the bar:** a **large title** in Instrument Serif at 30px with the page
    description under it in 14px `app-muted`. As the page scrolls, the large title collapses
    and the bar shows the title at 17px/600 sans, centred.
  - **Detail pages** (a guest, a list, a board): the bar's left is a back chevron with the
    parent's name ("‹ Guest list"). It replaces spec 62's breadcrumb on a phone.
- **Page actions** (spec 62 §5.2):
  - The page's one primary action becomes a 36px round `app-primary` + in the title bar's
    right ("Add household", "Add task", "Add job").
  - Secondary actions go behind a ⋯ beside it, as spec 48 does for Guests.
  - A page with no primary action shows only the ⋯.

### A2. The tab bar and More

- The tabs stay as they are: **Today · Tasks · Guests · Website · More** (spec 48), and a
  planner gets the same reduced set.
- The bar is frosted `app-surface` at 85% with a hairline top edge. Icons are 24px with 11px/500
  labels. The active tab is `app-primary`, others `app-muted`. Badges are red, as today.
- **More** keeps its bottom sheet, which now mirrors spec 62's sidebar:
  - spec 62's group labels with their places in inset grouped lists (each with a line icon in a
    28px `app-fill` tile), all groups open, including spec 62 §4.5's Seating and Day links, and
    Design's sub-pages indented under Design;
  - at the bottom, the wedding name and the account row (initials circle, name, email);
  - a grabber and "Done", and it closes as it does today.

### A3. Shared parts on a phone

| Part (spec 62 §5) | On a phone |
| --- | --- |
| View switcher | Full width under the large title, segments sharing the width equally. Five or more segments scroll sideways. |
| Underline tabs | One row that scrolls sideways, with the active tab scrolled into view. |
| Search field | Full width, 40px tall. |
| Card | Full width within the gutter, 12px radius, 16px padding. |
| Empty state | As on a laptop, with the action as a full-width primary button. |
| Prompt banner | The button moves under the text, full width. |
| Toast | Bottom centre, above the tab bar, full width within the gutter. |
| Table | Never shown on a phone. Each screen spec says what replaces it (spec 48's guest cards, for one). |
| Dialog | A bottom sheet: a grabber, a 16px top radius, the title at 17px/600, and the footer pinned to the bottom with its buttons full width side by side. It closes on swipe down, ×, Esc or the backdrop. |
| Inspector (spec 44) | A bottom sheet as today, restyled like the dialog sheet. |
| Floating bulk bar | Laptop only, as today (spec 48 §4). |

### A4. Each screen on a phone

These are the phone sections of specs 63–66, gathered here. Each keeps everything the screen
does today on a phone.

- **Guest list (63):**
  - spec 48's household cards, with the household name at 15px/600 and each person's reply
    as an 8px dot in spec 63's colours with its word;
  - the summary cards in a swipeable row, each with a continuous segmented bar;
  - the search field and Filters button;
  - the ⋯ with exports and import, and the round + for Add household.
- **Tasks (64):**
  - the view switcher under the title;
  - Board columns stacked vertically, each with its dot-and-count header;
  - List view keeps today's phone layout, restyled.
- **Seating (65):** today's phone seating with every control it has, restyled. The table dialog
  is a bottom sheet.
- **Run sheet (66):** the schedule card full width. The date navigator and By the hour · List
  switcher go on two rows inside it, and the event and Who filters go behind a Filters button.
- **Everything else** (Moodboards, Today, Inbox, Budget, Vendors, Events, Invitations, Registry, Website,
  Shots, On the day, Settings): the frame (A1), the tab bar (A2) and the shared parts (A3). Their
  bodies are not redesigned for a phone here (spec 48 §4 still applies).

### A5. Tablet portrait (768–1023px)

- The sidebar starts collapsed. The panel toggle opens it as an overlay drawer over the panel
  with a dimmed backdrop, and choosing a place closes it.
- The content panel has spec 62's 8px inset.
- Spec 62's page header, breadcrumb and shared parts apply, with header actions wrapping under
  the description.
- From 1024px up, spec 62's docked sidebar applies unchanged.

## 3. Not in this spec

- New phone features, such as bulk actions or inline editing on a phone (spec 48 §4 keeps
  those laptop-only).
- Redesigning the bodies of screens that have no Folia reference.
- Dark mode for the planner app (spec 62 Q4).
- Any public page, including day links (see the list at the top).

## 4. Build order

1. Part A frame: title bar, large title collapse, back chevron, round + and ⋯.
2. Tab bar and More sheet restyle.
3. Shared parts' phone variants (A3), including dialog → bottom sheet.
4. Tablet portrait drawer (A5).
5. Each screen's phone section (A4), as specs 63–66 are built.

Steps 1–4 ship with spec 62. Step 5 ships with each screen spec.

## 5. Test plan

- Unit: the existing `nav-groups` tests (tabs plus More list every place exactly once) pass
  unchanged.
- Headless Chromium at 320×568, 390×844 and 430×932, no sideways
  scroll, nothing under 44px tappable, the large title collapses.
- Headless Chromium at 768×1024 and 1024×1366: the overlay drawer opens and closes; at 1024 the
  sidebar docks.
- Every public page and printed sheet: pixel-identical before and after, at phone width too.
- The screenshot sweep (spec 62 §5.16) at 390×844 before and after, for every planner page.
- Bottom sheets: swipe down to close, and reduced motion gives a fade.
- typecheck, test, build.

## 6. Answered (2026-11-30)

| Q | Question | Answer |
| --- | --- | --- |
| 1 | Phone title bar | **Keep the wedding name and countdown** on top-level pages. |
| 2 | Tablet portrait sidebar | **Slide-over drawer** (A5). |

## Build status

Built on branch `claude/magical-franklin-bjmxvi` (session 67). Verified: typecheck, unit tests, `npm run build`, the public-page sweep (no differences), and headless Chromium on scratch pages with stub data. Not verified: a signed-in planner page on live data, a real phone, Safari.

Built: the phone title bar with a collapsing large title and back chevron, the More sheet (Design's pages, wedding and account at the bottom), bottom-sheet dialogs with swipe down, shared-part phone variants, the tablet-portrait drawer, the run sheet's Filters button. Not built: a round + title-bar action on every page (only Guests has it), the phone details of the Guest list, List view and Seating.
