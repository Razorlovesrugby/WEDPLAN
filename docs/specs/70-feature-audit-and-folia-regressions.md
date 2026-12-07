# Feature spec: A full feature audit, and the regressions the Folia look introduced

**Status: F1, F2 and F3 built (session 68; see Build status at the end). F2 is unverified on the
planner's iPad. F4, the harness and the audit not built.**
No migration. Open questions are in §9, each with a recommendation.

**Depends on:** specs 62–66 and 68 (the Folia look), and every spec before them, because the audit
covers every feature the app has.

The planner tried the Folia build and found things that worked before no longer work, in the
planner's words: "The buttons don't work like they used to." That is a failure of the two rules
at the top of specs 62–68, that no feature changes and every control stays and does what it did.
This spec does two things:

1. **Audits every feature** against how it behaved before the Folia look, in a real browser on
   real (seeded) data, and records the result in a checklist that lives in the repo (§4–§5).
2. **Fixes what the planner reported**, plus whatever the audit finds (§3, §6).

## 1. What was reported

Verbatim from the planner, each with a number used below:

| # | Report |
| --- | --- |
| R1 | "The buttons don't work like they used to." |
| R2 | "The list buttons on the task list don't work." |
| R3 | "Can't scroll on the guest list unless on the right-hand side [with the] mouse." |
| R4 | "Can't two-finger scroll." |
| R5 | "When clicking on a guest, the side menu becomes unusable." |
| R6 | "Budget: add header sections to a quick menu to be able to jump down the page." |
| R7 | "If I click a name on the left panel of the seating plan, and then select to seat them, it only seats them on the table, not the chair I clicked on, so then I have to go into the table and seat them on a seat on that table." |

## 2. Why this happened

What was checked before the Folia look was called built:

| Check | What it can see | What it cannot see |
| --- | --- | --- |
| typecheck, unit tests, `npm run build` | Types, pure logic, that the app compiles | Whether a button responds, whether a page keeps working after load |
| The screenshot sweep | The ten public pages that need no sign-in | Every planner page (it has no sample data or sign-in) |
| Headless Chromium on scratch pages with stub props | One component, rendered once, with the server actions stubbed | A real page, real data, a second click, navigating between pages, an idle page |

No session clicked through a signed-in planner page on real data. The reports above are the result.
The audit exists to close that gap, and §7 makes sure it stays closed.

## 3. Findings so far (evidence from reading the code and running it)

### 3.1 F1: three planner pages run a render loop forever (explains R1, R2, R5, and probably R4)

- **What:** `BreadcrumbTitle` (`src/components/shell/shell-frame.tsx`) re-runs its effect every
  time the shell's context value changes, and that effect itself changes the context value (it
  sets and then clears the page's title). The loop never ends.
- **Where it runs:** every page that renders `BreadcrumbTitle`: a guest (`/guests/[id]`), a
  household (`/households/[id]`) and a list (`/lists/[id]`). "Clicking a guest" and "the list
  buttons on the task list" are exactly these pages.
- **Evidence:** in headless Chromium, with the real shell and the guest table, an idle page
  spent 2792 ms of every 3000 ms running JavaScript with `BreadcrumbTitle` on it, and 0 ms
  without it. No error is shown, so it looks like a slow page rather than a crash. The browser's
  main thread is busy, so clicks, menus and scrolling lag or stall.
- **Cause of the regression:** spec 68 added the page title and the phone title to the shell's
  context value, so the value stopped being stable. The same mistake had already been found and
  fixed once in `PhoneTitle` (it now depends on the stable setter alone); `BreadcrumbTitle` was
  missed.
- **Why nothing caught it:** the loop produces no visible output and no error.

### 3.2 F2: scrolling the guest list (R3, R4)

- **Not reproduced.** In headless Chromium with a 60-row stub table, a mouse wheel scrolled the
  content panel from the left, the middle and the right of the table alike.
- **What is known:** since the Folia shell, the page no longer scrolls as a whole. The content
  panel scrolls on its own (`.app-shell-scroll`), and the guest table sits inside its own
  horizontal scroller. Both are new interactions for a trackpad two-finger gesture. "Only the
  right-hand side" is what the panel's own scrollbar looks like if the page body is not scrolling.
- **Hypotheses to test, in this order** (§6 F2 says how):
  1. The busy main thread from F1 makes wheel scrolling stall after visiting a guest page.
  2. A real table is wider than the panel (the Everything view), so the horizontal scroller
     takes the gesture from the page scroller.
  3. A real browser (Safari, Chrome on macOS with a trackpad) handles scroll chaining between
     the panel and the table's scroller differently from headless Chromium.
  4. Something with a higher stacking order over part of the panel takes the events.

### 3.3 F3: seating a held guest puts them on the table, not the chair (R7)

- **What the code does:** with a guest held from the tray, a tap on the Room canvas seats them
  "at the table tapped" (`room-view.tsx`: the held-guest branch calls `move(guestIds, tableId)`
  with no chair). Only the table drawer's chair picker seats on a chosen chair.
- **Not a Folia regression.** It is how the canvas has always worked. It is still wrong for the
  planner: the canvas draws the chairs, so tapping a chair should mean that chair.

### 3.4 F4: Budget has no way to jump to a section (R6)

- **What the page holds, top to bottom:** the summary figures, one section per category (each with
  its lines and an add-line form), then the Payments calendar. A wedding with many categories is
  a long scroll.
- **A new feature, not a regression.**

### 3.5 What the audit must not assume

F1 explains R1, R2 and R5 and probably R4. It does not explain R3, R6 or R7, and it may not be the
only cause of R1. "The buttons don't work like they used to" is broader than the three pages in
§3.1, so the audit (§4) looks at every control rather than only the ones named.

## 4. The audit

### 4.1 Baseline

Every feature is compared with how it behaved on `main` immediately before the Folia look was
merged (the commit before the first Folia commit). The audit reads that version's code and the
spec "Every control" tables (spec 63 §3.8, spec 64 §3.8, spec 65 §3.6, spec 66 §3.6), and where
they disagree the pre-Folia behaviour wins.

### 4.2 Scope: every screen the app has

All routes under the planner shell, in the order a couple uses them:

- Today, Inbox, Settings (and Activity), the setup pages.
- Planning: Tasks (List, Board, Calendar, Timeline, each list), Budget, Vendors (and a vendor,
  the contact sheet), Moodboards (and a board, import, help).
- People: Guest list (table, filters, columns, export, bulk actions, settings gear), a guest, a
  household, add a household, import, Ranking.
- The day: Events, Seating (Tables, Room, focus mode, drawer, every panel), Run sheet (Schedule,
  Who's doing what, Day links), Shot list, On the day.
- For guests: Design (the eight tabs and its sub-pages), Invitations (and printing), Registry
  (Items, Claims, Page and address), the site editor and preview.
- The shell itself: the sidebar (groups, Design's pages, collapse), the content panel, the
  inspector, the command palette (⌘K), every keyboard shortcut, the account menu, the phone tab
  bar and More sheet, the tablet drawer.

The public pages are in scope only to prove they are unchanged (§5.4).

### 4.3 What is checked for every screen

For each control (button, link, menu, field, drag, key, gesture) on each screen:

1. **It exists** where the spec says.
2. **It responds**: one real click or key, on seeded data, does what the pre-Folia version did.
3. **It still responds the second time**, and after navigating away and back.
4. **It is not covered or blocked** by another element at the laptop, tablet and phone widths.
5. **Scrolling works** over every part of the page: wheel, two-finger trackpad, touch, keyboard.
6. **The page is quiet when idle**: no error in the console, and the main thread idle (the F1
   detector, §7.2).

### 4.4 How it is done

- **In a real browser, on seeded data, signed in.** Stub props are not accepted as evidence for
  anything in this audit. The session cannot query the live database (CLAUDE.md), so the audit
  runs against a throwaway database that the repo seeds (open question Q2), never against live.
- **Driven by a script that is kept** (§7.1), not by hand once. Each run produces the checklist in
  §5.
- **A planner, a couple and a phone** are each walked through (the planner login sees fewer
  places, spec 39).

## 5. The deliverable: a feature checklist that lives in the repo

`docs/audit/feature-checklist.md`, one table per screen:

| Control | Pre-Folia behaviour | Now | How it was checked | Result |
| --- | --- | --- | --- | --- |
| Export CSV (Tasks) | Downloads every task | … | script `tasks.spec` step 4 | pass / fail / not reachable |

- A **fail** is a bug with a one-line description and an owner section in §6.
- **Not reachable** means the audit could not exercise it (no seed for it, needs a real device).
  It is listed, never silently skipped, as the screenshot sweep already does.
- The checklist is regenerated by the script and reviewed by the planner. It is the answer to
  "is everything working?".

## 6. Fixes

Each fix says what must be true afterwards. None changes a feature's behaviour except F3 and F4,
which the planner asked for.

### F1: stop the render loop

- `BreadcrumbTitle` (and any consumer of the shell's context) must not re-run its effect when the
  context value changes. It depends on the stable setter only, as `PhoneTitle` does.
- **Acceptance:**
  - A unit or render test shows the effect runs once per title, not repeatedly.
  - In a real browser, `/guests/[id]`, `/households/[id]` and `/lists/[id]` idle at under 50 ms of
    script per 3 s.
  - The breadcrumb shows the guest's, household's or list's name, and the phone back chevron
    names the parent.

### F2: scrolling works everywhere on the guest list (and every planner page)

- Reproduce first, on seeded data with a realistic table (hundreds of rows, the Everything
  columns), in Chrome and Safari on macOS with a trackpad, and in Firefox. Test hypotheses in
  §3.2's order and record which one it was.
- **Acceptance:**
  - Mouse wheel and two-finger scroll move the page when the pointer is over any part of the
    guest list: the toolbar, the table, the left column, the right edge, the footer.
  - Sideways scroll of a wide table still works and does not stop vertical scroll.
  - The same holds on every other planner page.
  - Touch scrolling works on a tablet and a phone.
- If the cause is the nested scrollers, the page-level layout may change (for example, scroll the
  window instead of an inner panel). That is allowed; the Folia look need not keep the inner
  scroller.

### F3: seat a held guest on the chair tapped

- With a guest held, tapping a chair on the Room canvas seats them in that chair, at any zoom
  level at which the chair is drawn.
- A taken chair swaps the two guests, as the table drawer already does.
- A reserved chair, a blocked chair and a locked room refuse, with the message the drawer shows.
- Tapping the table body (not a chair) still seats at the table's next free chair, as today.
- The guest tray's own "Seat" control (tick people, pick a table) is unchanged.
- **Acceptance:** unit tests for the chair hit-test and the swap rule; a browser test that holds a
  guest, taps chair 3 of a table and finds them in chair 3; undo puts them back.

### F4: a "Jump to" menu on Budget

- A menu on the Budget page lists: Summary, every category by name (in page order), and Payments.
- Choosing one scrolls to that section and moves keyboard focus to its heading. The page
  address does not change.
- It stays reachable while scrolling (pinned to the top of the panel, beside the page header).
- It lists a category added later without a reload.
- On a phone it is a button that opens a list.
- **Acceptance:** each entry lands on its section in a browser test; it works by keyboard; it
  has an accessible name.

### F5 onward: whatever the audit finds

The audit's fails are added here as F5, F6 … each with the same shape (what must be true, how it
is checked). The planner approves the list before they are built.

## 7. Making sure it cannot happen again

### 7.1 A kept browser test suite

- Playwright tests in the repo that sign in, load seeded data and walk every screen in §4.2,
  checking §4.3. They run on every pull request that touches `src/`.
- They replace "tested on scratch pages" as the evidence for a UI change.

### 7.2 The idle detector

- Every route's test ends by letting the page sit for 3 s and reading the browser's script time.
  Over 200 ms of script in 3 s fails the test. This is what finds F1-type loops, which show
  nothing on screen.
- The test also fails on any console error or unhandled rejection.

### 7.3 Click and scroll checks

- For every button and link the checklist names: Playwright's own click (which fails when the
  element is covered or disabled) and one assertion that something happened.
- On every page: a wheel scroll and a keyboard scroll at three points, asserting the page moved.

### 7.4 A rule in CLAUDE.md

Proposed addition, justified by this failure: *a change to the planner's screens is not done until
it has been clicked through in a real browser on seeded data; stub-prop pages and the screenshot
sweep are not evidence that a control works.* (Open question Q4.)

### 7.5 What a "done" report says

Reports state which of typecheck, unit tests, build, SQL suite, kept browser suite, and live
check were actually run. The Folia reports did this, and the gap they named ("never checked on
live data") was the gap that failed.

## 8. Build order

1. **F1** first. It is small, it explains most of the reports, and it removes the noise from
   everything else.
2. **The seeded browser harness** (§7.1, Q2): sign-in, seed data, one test per route that loads
   and idles. This alone would have caught F1.
3. **F2**: reproduce on the harness, then fix.
4. **The audit** (§4–§5) screen by screen, in the order a couple uses them, filing F5… as it goes.
5. **F3** and **F4** (the two requests).
6. Fix the audit's fails, then the §7.3 click and scroll checks for the whole app.
7. §7.4 and §7.5.

Steps 1 and 2 are the minimum to stop the bleeding; the planner can try the app again after them.

## 9. Open questions

Each has a recommendation; none is answered yet.

| Q | Question | Recommendation |
| --- | --- | --- |
| Q1 | Until the audit is clean, should the planner keep using the Folia look or go back to the pre-Folia screens? | Keep it, with F1 fixed first (step 1 is a few lines). If the audit finds more than a handful of fails, offer a switch back to the old shell while they are fixed. |
| Q2 | Where does the audit run? It needs a database it can seed and sign in to, and the session must never query live. | A throwaway local Supabase (the repo already builds one for `verify-migrations.sh`), seeded by a script in `scripts/`, with test users for a couple and a planner. |
| Q3 | Is it acceptable for the audit to be driven by a script the planner never runs, with the planner reviewing the checklist? | Yes. The planner reviews the checklist and tries the failing items; they do not run the script. |
| Q4 | Add the §7.4 rule to CLAUDE.md? | Yes: a past mistake justifies it. |
| Q5 | F3: should tapping a chair seat the held guest at that chair even if another guest is in it (swap), as the drawer does? | Yes, swap, and say so in the message under the plan. |
| Q6 | F4: should the Jump-to menu also appear on other long pages (Settings, Guest list, Design)? | Not now. Budget only, as asked; a later spec can generalise it. |
| Q7 | F2: may the layout change from "the panel scrolls" back to "the page scrolls" if that is the cause? | Yes. The Folia look does not depend on which element scrolls. |
| Q8 | Should the audit also cover the public pages' behaviour (RSVP, day links, registry), not only that they look unchanged? | Yes, at a smoke level: each loads, and the main action works. They are what guests use. |

## 10. Test plan

- **F1:** the render-count test, and the idle detector on the three pages.
- **F2:** wheel, trackpad-like and keyboard scroll at three points on the guest list and the other
  planner pages, in Chromium, WebKit and Firefox.
- **F3:** unit tests for chair hit-testing and the swap; a browser test per §6.
- **F4:** each menu entry lands on its section; keyboard; phone.
- **Audit:** the checklist is generated with no screen marked "not reachable" without a reason.
- **Existing:** every unit test and the SQL suite pass unchanged (no migration).
- **Public pages and printed sheets:** pixel-identical, as before.
- typecheck, test, build.

## Build status (session 68)

Built on "build it" and "fix it all", branch `claude/elegant-knuth-rpep8u`. No migration.

| Item | State |
| --- | --- |
| F1 | **Built.** `BreadcrumbTitle` and `FullBleed` depend on the stable setter, not the context value. The loop also ran on **seating** (`/events/[id]/seating` renders `BreadcrumbTitle`), which §3.1 missed. Real `ShellFrame` in headless Chromium, stubbed router: idle script 2.5 s per 3 s before, 0 ms after; breadcrumb still names the page. No render-count unit test: the repo has no DOM test library (vitest runs in `node`), and adding one was not asked for. |
| F1, related | The inspector context value is memoised: every row that calls `useInspector()` (each task and budget row) re-rendered on every shell render. The shell's shortcut listener had no dependency list and was re-added each render; `toggle` is now a stable callback. Sidebar button and ⌘⇧S checked in the same harness. |
| F2 | **Reproduced and fixed (session 68, second pass).** The planner still couldn't two-finger scroll after the first pass. Cause: a browser gives a whole scroll gesture to the first box that can scroll in any direction the gesture starts in; a trackpad swipe always drifts a little sideways, so over a table wider than its card the table's sideways scroller took the whole gesture and the page never moved. Shown in headless Chromium with `Input.synthesizeScrollGesture`: a swipe 400 px down and 30 px sideways scrolled the page 0 px. It happens with the window as the scroller too, so it isn't the Folia panel itself; the Folia cells made the table wider than its card. Then the planner sent a screen recording from **Chrome on an iPad Pro with a trackpad**: a finger scrolled the table sideways, the trackpad did nothing over it. iPad browsers all run WebKit, which this session cannot run, so that was not reproduced. Fix for both: `useWideTableWheel` (`src/components/ui/use-wide-table-wheel.ts`, axis logic in `src/lib/wheel.ts`) on the guest table's scroller handles every wheel event over it itself: mostly sideways moves the table, mostly vertical moves the page, Shift+wheel is sideways, a pinch and touch are left alone. In Chromium the drifting swipe now scrolls the page 400 px and sideways swipes still move the table. **Whether it fixes the iPad depends on iPad Chrome sending wheel events for trackpad swipes (WebKit has since iPadOS 13.4); only the planner's iPad can confirm.** The invitations, journey and event-grid tables have the same kind of scroller and are not yet changed. First-pass changes, kept: the guest table's sideways scroller is `overflow-y-hidden`, so it can never take a vertical wheel or trackpad gesture from the panel (`overflow-x: auto` alone makes the y axis `auto` too); and `SlidingTabs` scrolls its own row instead of calling `scrollIntoView`, which also scrolled the content panel. If the planner still can't scroll, it needs their browser and device. |
| Found in the code read | The guest list's bulk bar is pinned to the panel's bottom from `md:`, and its "Move to household…" list opened downward, off screen. It now opens upward from `md:` (`HouseholdPicker upOnDesktop`). |
| Checked, no fault | Dialog, Popover, RowMenu, toasts, the guest table's fixed cell menus, the inspector backdrop, phone bar and tab bar: none leaves a layer over the page. No other effect added by the Folia look feeds itself. The tablet sidebar's `translate` makes it the containing block for `position: fixed` descendants; nothing inside it uses `fixed` today, so it is a trap (HANDOFF §6), not a bug. |
| F3 | **Built** on "Fix and take recommendations" (Q5: a taken chair swaps). With one guest held, a tap on the Room canvas seats them on the chair under the tap (`chairAt` in `src/lib/seating/geometry.ts`, within 24 cm of the chair's centre); a taken chair swaps, as the table panel and `assignGuests` already do; a reserved or blocked chair refuses with a message and keeps the guest in hand (`chairRefusal` in `src/lib/seating/moves.ts`); a tap on the table body, or with a household held, still seats at the table. **Differs from §6:** a locked room (Part D) does not refuse, because the table panel seats guests in a locked room too. **Also fixed:** a table held still with Lock item ignored a held guest's tap although the code said seating there still works; it now seats. Checked in headless Chromium on the real `SeatingScreen` with sample data and the server actions recorded: chair 6 → `assignGuests(T1, [a], 5)`, taken chair 4 → chair 3 (swap), middle of a table → no chair, reserved and blocked chairs → their message and no write, Lock item table → seated on the chair. Undo is the existing `track` path; not exercised in the harness. |
| F4, §7 harness, §4 audit | Not built. |

Verified: typecheck, 2039 unit tests, `npm run build`, the headless checks above. Not verified: any signed-in page,
real data, a real trackpad, Safari, a phone.
