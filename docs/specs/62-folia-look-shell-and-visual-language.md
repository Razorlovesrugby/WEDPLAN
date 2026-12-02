# Feature spec: The Folia look — the shell and the visual language

**Status: built, not yet tried on live data.** No migration. No server action or query changes.

**Depends on:** spec 41 (the shell and `src/lib/nav-groups.ts`), spec 44 (the inspector),
spec 46 (the command palette), spec 48 (the phone tab bar).

**Visual and layout only, plus shorter ways in, for the whole set (62–68).** The look and the
layout change. No feature, data, server action, query or route is added, removed or changed.
Every button, menu, filter, panel and shortcut stays and does what it does today. The additions
are:
- the sidebar's collapsible groups (§9 Q2);
- the shorter ways in to existing screens listed in §4.4, each following a Folia pattern.

Each adds a way in and takes none away.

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

**First of a set** that gives WEDPLAN the look and layout of Folia (foliaplanner.com) while
keeping every WEDPLAN feature, route and piece of data as it is. WEDPLAN is private and never
public, so the layout, spacing, type and colour are matched as closely as possible, not just
borrowed. The name, logo and wording stay WEDPLAN's. The rest of the set is per screen:

| Spec | Screen |
| --- | --- |
| 62 | The shell and the shared parts every screen uses (this file) |
| [63](63-folia-look-guest-list.md) | Guest list |
| [64](64-folia-look-tasks.md) | Tasks (Board, List, Calendar, Timeline) |
| [65](65-folia-look-seating.md) | Seating plan |
| [66](66-folia-look-run-sheet.md) | Run sheet (Folia's Timeline) |
| [68](68-folia-look-phone-layout.md) | The phone and tablet-portrait layout (planner app only) |

Folia's Ceremony seating, Shopping list and Marriage License are features WEDPLAN doesn't have,
so no spec here copies them.

Reference screenshots (iPad landscape, Chrome) are in [`reference/folia/`](reference/folia/).
They are the only reference: Folia's app, not its marketing website. A screen with no app
screenshot (budget, vendors and the rest) takes the shared parts in §5 and nothing more until
there is one. The three `demo-*.png` files are the app demo embedded on Folia's site, an older
build with data in it. They're used for what a populated screen looks like (rows, chips, seated
chairs, the table dialog). Where a demo and a live screenshot differ (the sidebar's labels and
items, for one), the live screenshot wins.

### Reference screenshots

Live app:

| Guest list | Tasks (Board) |
| --- | --- |
| ![Guest list](reference/folia/guest-list.png) | ![Tasks board](reference/folia/tasks-board.png) |
| **Shopping list** | **Timeline** |
| ![Shopping list](reference/folia/shopping-list.png) | ![Timeline](reference/folia/timeline.png) |
| **Ceremony seating** | **Seating canvas** |
| ![Ceremony seating](reference/folia/ceremony-seating.png) | ![Seating canvas](reference/folia/seating-canvas.png) |
| **Design (Dream Board)** | |
| ![Design board](reference/folia/design-board.png) | |

Demo build, with data:

| Guest list, populated | Seating canvas, populated | Table dialog |
| --- | --- | --- |
| ![Guest list populated](reference/folia/demo-guest-list-populated.png) | ![Seating canvas populated](reference/folia/demo-seating-canvas-populated.png) | ![Table dialog](reference/folia/demo-seating-table-dialog.png) |
Every measurement below is read off them at a CSS width of about 1366px. Where a figure and a
screenshot disagree, the screenshot wins.

## 1. What was asked

> "I love the features of WEDPLAN but I want to replicate the UI UX of this… writing specs to
> replicate the exact UI but keep my features my own." — "WEDPLAN is never going public so just
> copy it."

## 2. Story

Olivia opens WEDPLAN on an iPad. On the left, on a soft grey background, is a sidebar: the
WEDPLAN wordmark, a list of places with a thin line icon each, and their names and account at
the bottom. The page itself sits on a slightly lighter panel with rounded corners. At the top of
that panel are a sidebar toggle and a breadcrumb, **Home › Guest list**. Under it is the page
title in a large serif, a grey one-line description, and the page's buttons on the right as
rounded pills, the main one in deep purple. Every screen is laid out the same way.

## 3. The look (design tokens)

The planner app gets its own token set, scoped to the planner shell's root element
(`ShellFrame`). The existing `--site-*` tokens on `:root` are **not changed**: the public site,
RSVP, `/i`, `/registry`, `/m` and day links read them and must look exactly as they do today.

### 3.1 Colour (light)

| Token | Value | Used for |
| --- | --- | --- |
| `app-canvas` | `#F4F4F5` | Behind everything; the sidebar sits directly on it |
| `app-panel` | `#FAFAFA` | The main content panel |
| `app-surface` | `#FFFFFF` | Cards, inputs, secondary buttons, popovers |
| `app-ink` | `#1C1C22` | Titles, body text |
| `app-muted` | `#6B6B76` | Descriptions, group labels, empty-state text |
| `app-faint` | `#A1A1AA` | Placeholder text, disabled icons |
| `app-line` | `#E4E4E7` | Borders and dividers |
| `app-fill` | `#ECECF0` | Active sidebar row, table header, search field fill |
| `app-primary` | `#3A2C6B` | Primary buttons, active underline tab, focus ring |
| `app-primary-hover` | `#2E2257` | |
| `app-toggle-active` | `#2F2F38` | The active segment in a view switcher |
| `status-green` | `#3FB950` | Attending, Done |
| `status-blue` | `#3B82F6` | Invited, In progress |
| `status-sky` | `#93C5FD` | Save the date sent |
| `status-orange` | `#F08C2E` | Unassigned / needs attention |
| `status-grey` | `#D4D4D8` | Not attending, Planned |
| `callout-green-bg` / `-border` / `-button` | `#EEF7EF` / `#BFE3C4` / `#1F6B3A` | Prompt banners (§5.9) |

The cut-line, tier and dietary colours in `tailwind.config.ts` stay as they are.

### 3.2 Type

- **UI face:** Inter, through `next/font/google`, with the system stack as fallback. Body 14px,
  line height 20px. Labels and buttons are 14px/500.
- **Page-title face:** Instrument Serif at 32px/400, tracking −0.01em, loaded through
  `next/font/google`.
- Sizes: page title 32px; card and section heading 16px/600; page description 14px `app-muted`;
  sidebar entry 14px; sidebar group label 13px `app-muted`; table header 14px/500; small
  metadata 12px.

### 3.3 Shape, depth and spacing

- Radius: buttons and toggles fully rounded (`9999px`); cards, columns, table and the content
  panel 12px; inputs inside forms 10px; sidebar rows 10px.
- Shadow: cards `0 1px 2px rgb(0 0 0 / 0.04)`; floating toolbars and popovers
  `0 4px 16px rgb(0 0 0 / 0.08)`. Nothing else casts a shadow.
- Spacing: 24px padding inside the content panel; 16px between header rows; 24px gap between
  board columns; 12px gap between buttons in an action row.
- Icons: 18px line icons, 1.5 stroke, round caps. `NavIcon`'s inline-SVG approach stays, with
  new drawings where Folia's differ.

## 4. The shell

### 4.1 Laptop and tablet (`md:` and up)

- **Canvas:** the whole window is `app-canvas`.
- **Sidebar:** 256px wide, no border, on the canvas. From top to bottom:
  - **Top row:** the WEDPLAN wordmark in the page-title serif at 28px on the left. On the
    right are two 18px icon buttons: the command palette (spec 46, replacing the header's
    `PaletteButton`). There is no light/dark switch; the planner app is light only.
  - **Places:** 16px under the top row. Today sits first, ungrouped. Then the four groups of
    `nav-groups.ts` (Planning, People, The day, For guests), each as a collapsible group. The
    places keep their WEDPLAN names.
    - *Group label:* a 32px row with the label in 13px `app-muted` at 12px left inset and a
      12px chevron on the right (pointing down when open, right when closed). Clicking it, or
      Enter/Space, opens or closes the group. It is a `button` with `aria-expanded`.
    - *Open by default.* What is open or closed is remembered per browser, wrapped in
      try/catch, and falls back to all open.
    - The group holding the current page is always open and can't be closed while you're on
      it. Collapsing a group hides its entries but never its badges: a closed group shows the
      sum of its entries' badges next to its chevron.
    - *Entry:* 36px tall, with an icon, a 12px gap and the label. The active entry has an
      `app-fill` background, 10px radius and a 500 label. Hovering gives a 50% `app-fill`.
      Badges (the Inbox count) sit right-aligned in 12px `app-muted`.
  - **Bottom, pinned:** Settings as an ordinary entry, then 24px of space. Then the wedding
    name in 16px/500 `app-ink` (moved from today's header), with the countdown beneath it in
    12px `app-muted` ("78 days to go"). Then the account row: a 36px circle with the user's
    initials on `app-fill`, the display name (500) over the email (12px `app-muted`), and an
    up/down chevron that opens today's `AccountMenu` as a popover above it.
- **Content panel:** fills the rest of the window with 8px inset from the top, right and
  bottom edges. `app-panel` background, 1px `app-line` border and 12px radius. It scrolls on
  its own; the sidebar never scrolls with the page.
- **Panel header row** (inside the panel, 56px tall, 24px side padding): a sidebar toggle
  (18px panel icon, the same toggle spec 41 made), then a 1px × 20px `app-line` divider, then
  the breadcrumb (§5.1).
- **Collapsed sidebar:** the sidebar is hidden and the panel fills the window with the same
  inset. The toggle stays in the panel header. The choice is remembered per browser as today.
- **Today's top header bar** moves into the sidebar; nothing in it is lost. The wedding name
  (still a link to Today) and the countdown go to the sidebar's foot. The Search button goes to
  its top row. The account menu, with every item it has today, opens from the account row.
- **The inspector** (spec 44) docks inside the panel on its right edge with a 1px `app-line`
  left border on `app-surface`. Its behaviour does not change.

### 4.2 Phone and tablet portrait

[Spec 68](68-folia-look-phone-layout.md) Part A sets the layout below 1024px.

### 4.3 Full-bleed screens

Canvas screens (seating, moodboards, venue designer) drop the breadcrumb and page header and
give the whole panel to the canvas, as Folia's Seating Chart and Design do. The panel header row
then holds the sidebar toggle and that screen's own tabs (e.g. "Main Floor Plan ▾ +"). The
canvas tools are spec 65. This spec only provides the `fullBleed` option on the page
frame.

### 4.4 Reaching things: Folia's patterns

Folia makes its tools quick to reach in six ways, read off the reference screenshots. The set
uses them to add shorter ways in to existing WEDPLAN screens. The old ways in all stay.

| Pattern | Where Folia shows it | Used in |
| --- | --- | --- |
| **P1.** Every main tool is a top-level sidebar entry | Seating Chart, Ceremony, Timeline (`seating-canvas.png`) | §4.5: Seating, Day links |
| **P2.** A page's own settings sit behind a gear in its header | Guest List, Timeline (`guest-list.png`, `timeline.png`) | Spec 63 §3.1 |
| **P3.** The lists a page depends on are managed from its header, as a button with a joined + | Timeline's "Locations \| +" (`timeline.png`) | Spec 66 §3.1 |
| **P4.** A section's sub-pages are indented under its sidebar entry | Design › Pinterest Boards, Colors and Fonts (`demo-seating-canvas-populated.png`) | §4.5: Design |
| **P5.** A related import is a tab of the page it feeds | Design's "Dream Board \| Pinterest" (`design-board.png`) | §4.6: Moodboards |
| **P6.** A starter set, or a suggested next step, is offered on the page it fills | Tasks' "Use starter tasks", Guest List's green banner (`tasks-board.png`, `guest-list.png`) | Spec 64 §3.1, spec 66 §3.2 |

### 4.5 New sidebar entries (P1, P4)

All are added to `nav-groups.ts`, so the sidebar, the More sheet and the command palette list
them. Every route already exists.

- **Seating**, in "The day" after Events, with a chairs icon. It goes to `/seating`, which
  already takes you to the one event with a plan or asks which event. It lights for `/seating`
  and `/events/[id]/seating`; Events stays lit for the rest of `/events`. The way in through
  Events stays.
- **Day links**, in "The day" after Run sheet, with a link icon. It goes to `/run-sheet/links`
  and lights for it and everything under it. The Run sheet tab of the same name stays. Couple
  only, as the page is today.
- **Design's sub-pages.** The Design entry gets a chevron. Opened, it shows today's eight Design
  tabs as indented entries, 32px tall at 14px `app-muted` with 28px of left inset: Invitation,
  Save the date, Registry, RSVP questions, Theme, Travel, Photos, Extras. It opens automatically
  on a Design page and otherwise remembers its state like the groups (§4.1). The tabs across the
  top of Design stay.

A planner sees an entry only if they may open its page today.

### 4.6 Moodboards: a Pinterest tab (P5)

- Underline tabs (§5.5) at the top of `/moodboards`: **Boards** · **Pinterest**.
- **Pinterest** (`/moodboards?tab=pinterest`) shows today's Pinterest card and clip-token card as
  the page body.
- The ⋯ → "Pinterest & clipper" panel and a board's "Import from Pinterest" button stay.

## 5. Shared parts

Each one is a component in `src/components/ui/` and replaces the equivalent `.btn`/`.card`/
`SubTabs` use as screens are moved over. Screens not yet moved over still match, because
`.btn`, `.btn-primary`, `.field` and `.card` get the new look **only inside the planner shell**:
the new rules are scoped under `ShellFrame`'s root class, e.g. `.app .btn`. The global `.btn`,
`.btn-primary`, `.field` and `.card` rules in `globals.css` are not edited. The public pages use
them (the wedding site and `/i` do), so they keep today's look.

1. **Breadcrumb.** "Home" › the section › the item, 15px. Ancestors are `app-muted` links and
   the current page is `app-ink`, with a 14px chevron in `app-faint` between them. "Home" is
   `/`. The trail comes from a pure `breadcrumbFor(pathname, titles)` in `src/lib/` built on
   `nav-groups.ts`. A detail page passes its own title (a guest's name, a list's title).
2. **Page header.** Two lines on the left: the title in the serif at 32px, with a status chip
   beside it if the page has one, then the 14px `app-muted` description. On the right, the
   actions row, vertically centred on the title. Below 1024px the actions wrap under the
   description. Every planner page gets a one-line description (the list is in the build).
3. **Buttons.** All 40px tall and fully rounded, with 16px side padding and an 18px icon 8px
   before the label.
   - *Primary:* `app-primary` fill with white text. Used for the one main action on a page
     ("+ Add guest").
   - *Secondary:* `app-surface` fill, 1px `app-line` border and `app-ink` text.
   - *Icon-only:* a 40px circle in the secondary style (the gear on Guest list and Timeline).
   - *Joined group:* two or more secondary or primary buttons sharing one pill, split by a 1px
     divider (Folia's "Import Guest List | + Add Guest" and "Locations | +"). A joined primary
     pair uses a 1px white/20% divider.
   - A small *Beta* chip (12px, `app-primary` text on 8% `app-primary`, flask icon) can sit
     inside a button. Nothing in WEDPLAN is marked Beta until a screen spec says so.
4. **View switcher.** Segments sit inside a pill with a 1px `app-line` border and `app-surface`
   fill, with 4px padding. Each segment is an icon plus a label at 14px. The active segment is
   an `app-toggle-active` pill with white text; inactive segments are `app-muted`. A light
   variant (white active segment on an `app-fill` track) is used only for date ranges
   (Day/Week/List). It replaces `SubTabs` wherever the choice is a view of the same thing (Board/
   List/Calendar, Grid/List).
5. **Underline tabs.** Labels at 16px, 24px apart, with a 1px `app-line` rule under the whole
   row. The active tab is `app-ink` with a 2px `app-primary` underline the width of its label
   plus 24px; inactive tabs are `app-muted`. Used where the choice is a different part of a
   section (To buy / Purchased, Seating layout / Processionals). Every other `SubTabs` use
   becomes one of these two.
6. **Search field.** Full width, 44px, fully rounded, `app-fill` background, no border, an 18px
   search icon 16px from the left, and an `app-faint` placeholder ("Search items…"). Focus adds
   a 2px `app-primary` ring at 30%.
7. **Card.** `app-surface`, 1px `app-line` border, 12px radius and the card shadow. A card
   header is 48px tall: an 8px colour dot, the title at 16px/600, and a count in `app-muted` as
   "(0)", with a 1px rule under it.
8. **Empty state.** Centred in its container: one line of 16px `app-muted` text ("No guests
   yet."), an optional second line, then the primary button if there is a single obvious
   action. Inside a board column it is just one line of 14px `app-faint` text ("Drag a task here
   to start it").
9. **Prompt banner.** A full-width `callout-green-bg` box with a 1px `callout-green-border`
   border and 12px radius. On the left is a 16px/600 title over a 14px description. On the
   right is a small rounded button with a `callout-green-button` fill and a "+" icon. Used for
   one suggested next step per page, which a screen spec defines.
10. **Toast.** Bottom right, 24px from the edges. `app-surface`, 1px border, 12px radius and the
    floating shadow. A check-circle icon, then a 14px message. It auto-dismisses after 4s.
    Today's success messages use it.
11. **Table frame.** For specs that use it (63): an `app-fill` header row with 12px top radius,
    48px rows on `app-surface` with `app-line` dividers, and a footer outside the frame: the
    "N households · N guests" count on the left; "Rows [100 ▾]", "Page 1 of 1" and a joined
    « ‹ › » pager on the right.
12. **Dialog.** For small, quick edits (a table, a shopping item, an event). Big edits (a guest,
    a website block) stay in the right-hand inspector (spec 44). A screen spec says which one
    each edit uses.
    - Centred on a 40% black scrim, with `app-surface`, 16px radius and the floating shadow.
      Width is set by the screen spec (the table dialog is about 1000px).
    - Header: the title at 20px/600 with an optional pencil to rename it inline, a 14px
      `app-muted` subtitle under it ("66-inch round table · 10 seats"), and a × at top right.
    - Body: 24px padding.
    - Footer: a 1px rule, then a destructive button on the left (`#C8555A` fill with white
      text, 10px radius, trash icon) and the primary button on the right ("Continue", 10px
      radius).
    - Esc and the × close it. Focus is trapped inside and returns to whatever opened it. Below
      `md:` it becomes a bottom sheet.
    - Reference: `demo-seating-table-dialog.png`.

### 5.13 Button and control states

Every button and control (primary, secondary, icon-only, joined, view-switcher segment, tab,
sidebar entry, chip that acts, menu item) has all of these states:

| State | Look |
| --- | --- |
| Rest | As §5.3 |
| Hover (pointer only) | Fill 4% darker (primary: `app-primary-hover`; secondary and icon: `app-fill` at 60%). Never on touch. |
| Pressed | Scale to 98% for 100ms, fill 8% darker. The feedback that matters on touch. |
| Focus (keyboard) | A 2px ring of `app-primary` at 40%, 2px outside the shape, shown only for keyboard focus (`:focus-visible`) |
| Selected / current | View switcher, tabs, sidebar: as §4.1, §5.4, §5.5. Toggle buttons also set `aria-pressed`. |
| Disabled | 50% opacity, no hover or press, `cursor: not-allowed`. The control keeps its tooltip, saying why when today's does. |
| Busy | Keeps today's busy words ("Saving…", "Generating…") with a 14px spinner before them. The button keeps its width, so nothing beside it moves. A second press does what it does today. |
| Destructive | The same states on `#C8555A` (hover `#B4474C`); secondary destructive is red text on `app-surface` |

Inputs, selects and the search field add:
- *focus*: the ring, plus an `app-primary` border;
- *error*: a `#C8555A` border with today's error text under the field.

Checkboxes and radios are 18px, `app-primary` when checked, with the same focus ring.

### 5.14 Motion

Motion explains a change. It never delays one. Durations and curves:

| What moves | How |
| --- | --- |
| Hover and colour changes | 150ms ease-out |
| Popovers, menus, the account popover, tooltips (after a 500ms hover delay) | Fade in and scale from 98%, 150ms ease-out, from the side they open on. Close: fade 100ms. |
| Dialogs | Scrim fades in 150ms; the dialog fades in and scales from 96%, 200ms ease-out. Close: 150ms. |
| Bottom sheets (phone) | Slide up with a spring, about 300ms, slightly damped. Swipe down follows the finger and closes past a third of the height or on a fast flick. |
| Inspector (spec 44) | Slides in from the right, 200ms ease-out. Content fades in after the slide. |
| Sidebar collapse | Width animates over 200ms ease-in-out; labels fade out in the first 100ms, so they never squash. |
| Sidebar groups and Design's sub-entries | Height animates over 200ms; the chevron turns 90° with it |
| View switcher | The active pill slides to the new segment, 200ms ease-out |
| Underline tabs | The underline slides and resizes to the new tab, 200ms ease-out |
| Toasts | Slide up 8px and fade in, 200ms. They stay 4s (paused while hovered or focused), then fade out over 150ms. Several stack upwards, 8px apart. |
| Board cards being dragged | Lift with the floating shadow and scale to 102%. Other cards make room over 200ms. Drop settles over 150ms. |
| Collapsing household rows (spec 63) | Height animates over 200ms |
| Large title on a phone (spec 68) | Collapses into the title bar as you scroll, tied to the scroll, no timer |
| Page changes | No page transition. The new page appears at once, with the skeleton (below) if it's still loading. |

- **Loading:** each planner route's `loading.tsx` shows a Folia-style skeleton of that screen's
  frame (the header, then grey `app-fill` blocks where cards and rows go, with a soft shimmer
  over 1.5s). There is no spinner in the middle of the page.
- **Only `transform` and `opacity` animate**, plus height for the collapsing rows and groups.
  Nothing animates a shadow or a filter.
- **Reduced motion** (the system setting) turns every movement into a 150ms fade, and the
  skeleton shimmer stops.

### 5.15 Density: comfortable and compact

Folia's sizes (§5.3, §5.11) are roomy, and WEDPLAN's data screens hold far more. Two densities:

| | Comfortable (default) | Compact |
| --- | --- | --- |
| Buttons and toggles | 40px tall, 16px side padding | 32px tall, 12px side padding, 13px text |
| Table rows | 56px (two-line) / 48px | 44px (two-line) / 36px |
| Card padding | 24px | 16px |
| Icons | 18px | 16px |

- **Compact is used** for the guest table and its toolbar (spec 63), the seating page's panels
  and the focus toolbars (spec 65), and the run sheet's List view (spec 66).
- **Everywhere else is comfortable**: page headers and every other screen.
- **Touch targets** stay at least 44px on touch screens in both densities. On touch, compact
  only tightens the spacing between controls, never the controls themselves.

### 5.16 Screenshot sweep

A script, `scripts/screenshot-sweep.mjs`, captures a full-page screenshot of every planner route
and every public route (the "Nothing public changes" list) with sample data. It runs in headless
Chromium at 1366×1024 and 390×844 and writes each capture to a folder named for the run. A second
run compares against a chosen earlier run and lists every page that differs, with a side-by-side
image.

- Sample data comes from the preview routes (`src/app/(preview)`) where they cover a screen.
  Where they don't, the sweep lists the screen as "not covered"; it never skips one silently.
- **Every build step in specs 62–68 runs it before and after.**
  - Public pages and printed sheets must show no difference.
  - Planner pages must differ only in look: each changed page is opened and every control in
    its spec's "Every control" table is checked, by eye and by its accessible name.
- The sweep checks only look. It never writes to a database (CLAUDE.md: no queries from a
  session).

## 6. Not in this spec

- Any page's own layout below its header: those are specs 63–66 and 68. Moodboards and every other screen without its own spec get this spec's shell and shared parts only.
- Dark mode. A later spec of its own.
- Anything Folia has that WEDPLAN doesn't: a notifications bell, Feedback, Help Center, the chat
  bubble, "Pro" badges, starter-task templates. None are added. A screen spec may propose one.
- Renaming any route.
- Any public page, or any printed sheet (see the "Nothing public changes" list at the top).

## 7. Build order

0. The screenshot sweep (§5.16), and a baseline run before anything else changes.
1. Tokens and fonts: the planner token set on `ShellFrame`, Inter and the title serif through
   `next/font`, and the new values for `.btn`, `.btn-primary`, `.field` and `.card`, scoped to
   the planner shell. Button states (§5.13) and the two densities (§5.15). Sweep.
2. `src/lib/breadcrumb.ts` (pure) with unit tests. `nav-groups.ts`: the §4.5 entries and
   Design's sub-entries, with tests.
3. The shell: sidebar, content panel, panel header, the header bar's contents moved into the
   sidebar, inspector docking.
4. `src/components/ui/`: `PageHeader`, `Button`/`ButtonGroup`, `ViewSwitcher`, `UnderlineTabs`,
   `SearchField`, `Card`, `EmptyState`, `PromptBanner`, `Toast`, `Dialog`, with their states and
   motion (§5.13, §5.14). Sweep.
5. Every planner page's header converted to `PageHeader` with a description, and every
   `SubTabs` converted per §5.4/§5.5. Page bodies are not touched. Loading skeletons (§5.14).
   Sweep.
6. Phone: tab bar and title bar on the new tokens.

### 7.1 The whole set, in order

Each step is built, checked (typecheck, tests, build, sweep) and tried by you on live data before
the next starts.

| Step | What | Why here |
| --- | --- | --- |
| 1 | Spec 62 steps 0–3: sweep baseline, tokens, fonts, states, densities, shell | Everything sits on it |
| 2 | Spec 62 steps 4–6: shared parts, headers, phone frame | Every screen looks consistent from here on |
| 3 | The cheap shorter ways in: sidebar entries (62 §4.5), the guest list gear (63), People \| + and Day links · N (66), Use the countdown (64), the Pinterest tab (62 §4.6) | Small, and they help straight away |
| 4 | Spec 63, Guest list | Most-used screen, best references |
| 5 | Spec 64, Tasks | |
| 6 | Spec 66, Run sheet, with the day links prompt | |
| 7 | Spec 68, phone and tablet portrait, screen by screen | Needs 63–66's layouts first |
| 8 | Spec 65, Seating | Largest (about 12,000 lines) and riskiest; last, with everything else settled |

## 8. Test plan

- Unit: `breadcrumbFor` for a top-level page, a detail page, a nested route such as
  `/events/[id]/seating`, `/`, and an unknown path.
- Unit: the existing `nav-groups` tests still pass; every entry has an icon. `activeHref`
  lights Seating for `/seating` and `/events/x/seating`, Events for `/events/x`, Day links for
  `/run-sheet/links/print`, and Design for every Design sub-page. The tab bar and More list
  every place exactly once. A planner gets only the entries they may open.
- Unit (pure, in `src/lib/`): which groups are open, given the saved state and the current
  page. The current page's group is always open, a missing or unreadable saved state means all
  open, and a closed group's badge is the sum of its entries' badges.
- Headless Chromium at 1366×1024: screenshots of Guest list, Tasks and Run sheet, put side by side
  with `reference/folia/` and checked by eye for sidebar width, title size, button shape and
  panel inset.
- Headless Chromium at 390×844: the tab bar and title bar; no horizontal scroll.
- Every public page in the "Nothing public changes" list, and every printed sheet, with sample
  data: screenshots before and after are pixel-identical. Any difference fails the build step.
- The screenshot sweep (§5.16) after each build step. Public pages and printed sheets show no
  difference.
- Keyboard: every control reachable by Tab, its focus ring visible, its state announced.
- Reduced motion on: no movement, only fades.
- typecheck, test, build.

## 9. Answered (2026-11-29)

| Q | Question | Answer |
| --- | --- | --- |
| 1 | Title serif | **Instrument Serif.** |
| 2 | Sidebar layout | **Collapsible groups** (§4.1). Rejected: one flat list; fixed group labels. |
| 3 | Place names | **Keep WEDPLAN's.** |
| 4 | Dark mode | **Not now.** A later spec. |
| 5 | Convert every page's header here? | **Yes**, build step 5. |
| 6 | Primary colour | **Folia's purple**, `#3A2C6B`. |
| 7 | Dialogs or the side panel for editing, in 63–66 | **Dialogs for small edits, the inspector for big ones** (§5.12). |
| 8 | Next spec | **63, Guest list.** |

Build waits for "build it".

## 10. Answered (2026-11-30)

| Q | Question | Answer |
| --- | --- | --- |
| 2 (again) | Keep the collapsible groups, the one change in behaviour? | **Keep them.** |
| 9 | Design's sub-entries: open by default, or only on Design pages? | **Only on Design pages**, then remembered. |

No open questions.

## Build status

Built on branch `claude/magical-franklin-bjmxvi` (session 67). Verified: typecheck, unit tests, `npm run build`, the public-page sweep (no differences), and headless Chromium on scratch pages with stub data. Not verified: a signed-in planner page on live data, a real phone, Safari.

Steps 0–6 built: the sweep script (`scripts/screenshot-sweep.mjs`), planner tokens and fonts, button states and densities, the sidebar and content panel, `src/components/ui/` parts, `PageHeader` on every planner page, loading skeletons, the Moodboards Pinterest tab. Not built: the §8 test plan as written (the unit tests for the breadcrumb, nav entries, day stepping and tab matching exist). The print pages, contact sheet and Design pages keep their old header position (Design's tabs sit above its title).
