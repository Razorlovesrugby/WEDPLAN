# Feature spec: The Folia look — the run sheet

**Status: built, not yet tried on live data.** No migration. No server action or query changes.

**Visual and layout only, plus shorter ways in.** The look and the layout change. No feature,
data, server action, query or route is added, removed or changed. Every button, menu, filter,
panel and shortcut stays and does what it does today. The only additions are shorter ways in to
existing screens, following Folia's patterns (spec 62 §4.4). Each adds a way in and takes none
away.

**Nothing public changes** (spec 62's list: the wedding site, RSVP, registry, shared boards and plans, day links, sign-in pages, printed sheets).

**Depends on:** spec 62 (the shell and shared parts, the dialog), spec 5 part B and spec 50 (the
run sheet), spec 56 (Schedule · Who's doing what · Day links), spec 54 (day links).

The run sheet in the layout of Folia's Timeline, carrying everything WEDPLAN's run sheet does:
jobs with start and end, people and vendors, events, several days, the By the hour and List
views, the Who filter, Who's doing what, and day links.

## References

| Live, Timeline (empty) |
| --- |
| ![Timeline](reference/folia/timeline.png) |

There is no populated reference yet. The rows of a day keep WEDPLAN's layout, in spec 62's
shared parts, until a screenshot arrives.

## 1. What was asked

> "Replicate the exact UI but keep my features my own."

## 2. Story

Olivia opens Run sheet. Under the serif title is a card with "‹ Saturday, 20 February 2027 ›"
at its top left and a light By the hour · List switcher at its top right. The day's jobs run down the
card by the hour. She picks the welcome-drinks event, which has no jobs yet, and the card shows
today's empty message with a dashed "+ Add job" button.

## 3. The page

### 3.1 Header (spec 62 §5.2)

- Underline tabs above the header (spec 62 §5.5): **Schedule** · **Who's doing what** · **Day
  links**. They replace `RUN_SHEET_TABS`'s `SubTabs`.
- Title "Run sheet". Description: "Plan your wedding day schedule".
- Actions:
  - **Day links**, a secondary button with a link icon and the count of people with a link
    ("Day links · 8"), going to the Day links tab. It is a shorter way in from the schedule,
    which is where you are when you assign jobs.
  - **People | +**, a joined secondary button (P3, spec 62 §4.4), couple only as today's link
    is. **People** opens today's `PeopleEditor` in the inspector, with everything it has in
    Settings. **+** opens it with a new person's row ready. You stay on the schedule; Settings →
    People stays. Deep link: `/run-sheet?panel=people`. Today's "Add or edit people" link stays
    as well, where it is;
  - **+ Add job**, primary, which opens today's job editor (§3.5).

### 3.2 The schedule card

- One card (spec 62 §5.7).
- **Card header (56px):**
  - On the left, the date navigator: "‹" and "›" 32px icon buttons around the day at 16px/500
    ("Saturday, 20 February 2027", in the wedding's timezone). It replaces today's day chooser
    and steps through the same days. With a single day the arrows are hidden.
  - On the right, the light view switcher (spec 62 §5.4): **By the hour** and **List**, with
    today's words and `?view=` values (spec 56 chose "By the hour").
  - The event filter (`?event=`) and the Who filter (`?who=`) sit between them as two small
    selects.
- **By the hour:** the day's jobs by the hour, as today. The hour labels are 12px `app-muted` in a
  56px gutter. Each job is a block with a 3px left bar in its event's colour (or `app-primary`),
  the title at 14px/500, the time range and people at 12px `app-muted`, and a `app-surface`
  fill with a 1px border and 8px radius.
- **List** (compact density, spec 62 §5.15): as today, every day, with each day's name as a 13px/600 heading with a rule, and rows of
  time · title · people · vendor.
- **Empty:** today's empty messages, word for word ("Nothing on the run sheet yet…", "<event>
  has no jobs yet…"), centred in 15px `app-muted`. Under them is a dashed-border pill button
  "+ Add job" (1px dashed `app-line`, `app-muted` text, 40px tall), which opens the same editor
  as the header button.

### 3.3 Who's doing what and Day links

The same header and tabs. Their bodies keep their layout in spec 62's cards, chips and buttons,
with two shorter ways to a day link:

- **Who's doing what:** a person's link state ("Link made", "Link opened") becomes a link to
  their row on the Day links tab, where Copy link already is. The "make link" button stays.
- **Day links prompt** (P6, spec 62 §4.4): on the schedule, in spec 62's prompt-banner style,
  when someone with a job has no link yet: "3 people with jobs don't have a day link yet", with
  a **See day links** button to the Day links tab. The count comes from data the run sheet
  already loads (who has jobs and the link states). It is hidden when everyone has a link, and
  before anyone has a job.

### 3.4 Reaching day links: every way in

| Way in | Status |
| --- | --- |
| Run sheet → Day links tab | Today, kept |
| Links from the shot list and tasks-on-the-day | Today, kept |
| Sidebar → Day links (spec 62 §4.5) | New |
| Run sheet header → Day links · 8 | New |
| Who's doing what → a person's link state | New |
| Run sheet prompt, when someone has no link | New |
| Settings → People → a person's **Day link** (beside today's "their day" link) | New, to the Day links tab |

### 3.5 Job editor

Today's job editor (already a dialog) in spec 62's dialog look (§5.12), with today's title,
fields, buttons and delete confirmation, unchanged.

### 3.6 Every control on the run sheet today, and where it is

| Control today | Where it is |
| --- | --- |
| Schedule · Who's doing what · Day links tabs | Underline tabs (§3.1) |
| By the hour · List | View switcher in the card header (§3.2) |
| Day chooser | The ‹ day › navigator, same days (§3.2) |
| Event filter and its clear link | Card header (§3.2) |
| Who filter | Card header (§3.2) |
| Add or edit people | Kept, and also the header's People \| + (§3.1) |
| Add job | Header, primary (§3.1) |
| Job editor (every field, delete) | Same editor, restyled (§3.5) |
| Empty messages | §3.2, word for word |
| Who's doing what and Day links controls | Kept (§3.3) |

## 4. Not in this spec

- Any change to what the run sheet can do. It has no exports today and gets none here.

- Folia's "Hair & Makeup" scheduler, "Locations" and "Notes" buttons. WEDPLAN has no such
  features; a later spec can propose them.
- A Week view.

## 5. Build order

1. Tabs, header and actions.
2. Schedule card: date navigator, switcher, filters.
3. Day and List restyle; empty state.
4. Job editor restyle.
5. The other two tabs' restyle; phone.
6. Shorter ways in: Day links · N, People | +, the day links prompt, link states to rows, and
   Settings → People's Day link.

## 6. Test plan

- Unit: the date navigator's previous/next day steps through exactly the days today's chooser
  offers.
- Every existing run sheet unit test passes unchanged.
- Unit (pure, `src/lib/`): the prompt's count of people with a job and no link, from the jobs'
  assignees and the link states. Zero jobs and everyone linked both hide it.
- Headless Chromium: every way in listed in §3.4 reaches the Day links tab; a person added
  from People | + shows in Settings → People.
- Headless Chromium at 1366×1024 compared with the reference; at 390×844 no horizontal scroll.
- The screenshot sweep (spec 62 §5.16) before and after; every control in §3.6 checked. The
  day-links print sheet is pixel-identical.
- typecheck, test, build.

## 7. Decisions

- "Run sheet" keeps its name.

No open questions. Folia's Week view is a feature WEDPLAN doesn't have, so it is not part of
this visual change.

## Build status

Built on branch `claude/magical-franklin-bjmxvi` (session 67). Verified: typecheck, unit tests, `npm run build`, the public-page sweep (no differences), and headless Chromium on scratch pages with stub data. Not verified: a signed-in planner page on live data, a real phone, Safari.

Built: header actions (Day links · N, People | +, + Add job), schedule card with the ‹ day › navigator, event and Who selects and the view switcher, the day links prompt (`peopleWithoutLink`), link states linking to their Day links row, Settings → People's Day link, the job editor in the dialog look.
