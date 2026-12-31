# Handoff

**Living document.** Rewritten at the end of each work chunk. It holds the current state and the three most recent sessions. Older sessions are in [`history/sessions.md`](history/sessions.md). A new session needs this file and `docs/wedding-platform-spec.md`.


## Start here (read this first)

**What this is.** WEDPLAN: a wedding planning platform. Couples sign themselves up at `/start` and plan with their collaborators; guests reach RSVP links and wedding websites without an account. Next.js App Router on Vercel, Supabase (Postgres, Auth, RLS keyed to `wedding_id`), TypeScript, Vitest. `README.md` is the overview; `docs/wedding-platform-spec.md` is the technical spec; `docs/specs/README.md` is the index of per-feature specs and how the spec process works.

**Where it stands. It is live and has real users.** The planner reported in session 55 (2026-11-09) that the app is deployed, works, and is in use by real couples and their guests. That is the planner's word: no session has run `scripts/verify-live.mjs` or seen the live project, so which migrations are applied is checked only by the planner. Per-spec status is in `docs/specs/README.md`. Migrations run `0001`–`0066`.

| Migration | On live |
| --- | --- |
| `0001`–`0061` | Applied (the planner, 2026-11-27) |
| `0062` | Not recorded. It only changes the old seating, which `0065` removes, so it no longer matters |
| `0063`, `0064` | Applied by hand (the planner, 2026-12-26) |
| `0065` | Not recorded as applied. Only after the code without the old seating is live (merged in PR #127) |
| `0066` | Not recorded as applied. `/seating` needs it, and its code is on `main` (PR #128) |

**What that changes.** Every migration now runs against real guest data: no destructive change to a column without a backfill, and check what a live database already holds before assuming a fresh one. Guest-facing pages (`/w`, `/rsvp`, `/i`, `/m`, `/registry`, `/privacy`) are used by people with no account and no way to report a bug except to the couple. The app serves many weddings, so nothing may assume there is only one (session 55 found the privacy notice doing exactly that).

**What has and hasn't been verified by a session.** Typecheck, unit tests, the three SQL scripts and `npm run build` pass. Some screens were rendered in headless Chromium with sample data. Beyond the planner's report above, no session has checked anything against live Supabase, a real phone, a printer or a real inbox. Say which checks you actually ran.

**How to work here.**
- Rules and conventions are in `CLAUDE.md`; section 8 below has the full convention list. A spec request is not a build request.
- Verify with `npm run typecheck`, `npm test`, `./scripts/verify-migrations.sh` (non-root user) and `npm run build` (with the placeholder env from `.github/workflows/verify.yml`; without `NEXT_PUBLIC_SITE_URL` the build fails on `/api/export/[kind]`), and say which you ran.
- At the end of a work chunk, rewrite the "Recent sessions" block below (keep about three), and move older entries to [`history/sessions.md`](history/sessions.md).

**Map of this file.** Recent sessions (next) → 1 What exists → 3 Where this veered off the spec → 5 Things worth knowing before changing anything → 6 Traps → 7 Deliberate exceptions → 8 Conventions → 9 Open questions. Sections 0, 2 and 4 (live project, unverified, launch checklist) and the old "Active work" note were pre-launch and moved to [`history/sessions.md`](history/sessions.md) in session 55; the numbers are kept because specs cite them.

---

## Recent sessions

**Session 72 (spec 54's look redone: helper pages, the shot list, `/run-sheet/links`; no migration):** on branch
`claude/relaxed-fermat-vr6udf`. The planner asked for an analysis of the app and for day links to feel like an Apple app.

- **Built:** see "Look redone" in spec 54's Build status. Day links are Apple blue for every wedding, not the site's accent.
- **Bugs fixed on the way:** "no jobs yet" shown when every job was done; Undo failing after a section's last shot; offline shot
  taps lost from view on a change of tab; a Standby banner and 3-second polling that never ended after the day.
- **Verified:** typecheck, 1654 unit tests, build, and headless Chromium with sample data and faked actions (light, dark, 320 px,
  large text, axe, idle). SQL suite (895 assertions), bootstrap and restore scripts pass; no SQL changed. **Not verified:** live, Safari, a real phone.

- **Security (same session):** Next.js to 15.5.31; `pdfjs-dist` removed (unused); `frame-ancestors 'self'`, `nosniff` and a
  permissions policy on every response (`next.config.mjs`); day links throttle only failed lookups, so bad links on a shared
  Wi-Fi no longer lock out good ones. **Open:** the RSVP link and moodboard share still check the throttle first; zod 3's
  advisory needs v4; the postcss bundled in Next (build time only); no limit on how fast a valid link can upload;
  `/api/health` shows setup details without a login.
- **Docs (same session):** this file, `README.md`, `SECURITY.md` and the spec index brought up to date; the CPU spec
  renumbered from 71 to 72; the per-session check logs moved to `history/sessions.md`.

**Session 71 (spec 75 rewritten with the planner and built: the new seating plan; migration `0066`):** on branch
`claude/determined-thompson-2o1brx`. Designed on a clickable mock-up first; the planner then said "spec it up, can also build it".

- **Built:** `/seating` in two steps, Tables and Seats, for one event. Round, long and U tables (a U is three tables joined,
  seats set per table, outside and inside). Two tables and one function (`seat_save`) in `0066`. `has_seating` on the event is used again.
- **Apply on live:** `0066` before or with the deploy, because `/seating` reads its tables. It doesn't depend on `0065`.
- **Verified:** typecheck, 1653 unit tests, SQL suite (895 assertions), bootstrap and restore scripts, `verify_migrations_applied.sql`
  against the suite's database, build, and the real `SeatingScreen` in headless Chromium with the server actions faked (spec 75
  Build status). **Not verified:** live Supabase, a signed-in page, Safari, an iPad or a real phone.
- **Revised the same day (spec 75 §9):** the U redrawn to the planner's layout, and all measurements taken off the screen. Next is
  v2, measuring: a width per person (theirs is 49 cm) and real table sizes. No schema change.
- **Not confirmed by the planner:** the assumptions in spec 75 §8.

**Session 70 (spec 74 built: the old seating removed; migration `0065`):** on branch `claude/gifted-knuth-ac31sl`,
PR #127. "Build both specs", no answers, so the recommended defaults.

- **Spec 74:** all old seating code deleted (about 28,000 lines), with the Seating nav entry and route; `0065` drops
  its 15 tables, 2 views, 13 functions and 3 enums with their data, redefines `change_wedding_timezone()` without them,
  and takes `seating` out of day links. **`has_seating` kept** (a change from spec 74 Q2) for a future seating design;
  the event editor's switch does nothing until then.
- **Spec 75 taken out again.** It was built (`0066`, new screens), then removed on 2026-12-27: it was Claude's design,
  not the planner's ("I haven't designed a new seating spec"). Spec 75 is back to proposed; the planner will design
  seating. (Session 71 then built the planner's own design, with a new `0066`.)
- **Apply on live in this order:** deploy the branch; then `0065` (applying it first breaks every page that read the
  old tables); then delete `seating/` in the `moodboards` storage bucket.
- **Verified:** typecheck, 1629 unit tests, SQL suite (`0001`–`0065`, 864 assertions), build. **Not verified:** live.
- **Still open:** spec 72 (CPU, the unknown caller).

---

## 1. What exists

### Database — `supabase/migrations/`

Numbered migrations `0001`–`0066`, applied in order. `supabase/migrations/README.md` says what each one creates and how to
apply it; the table under "Where it stands" says what is on live. `bootstrap.sql` makes a wedding by hand; `/start` is
the normal way since spec 40.

Tenancy is enforced by composite foreign keys on `(parent_id, wedding_id)`, not
by triggers or by application code. `tier` is derived in a view, never stored.
`households.rank` is a fractional index pinned to `COLLATE "C"`.

### Application — `src/`

Planner screens (signed in):

| Route | What it does |
| --- | --- |
| `/` | Today: what is due and overdue, with links to the lists behind each number |
| `/inbox` | What guests sent: questions, song requests, guestbook notes, registry claims, recent can't-comes |
| `/lists`, `/lists/[id]` | Lists, smart views, sections, sub-items, assignment |
| `/calendar`, `/board`, `/timeline` | The same dated items as a month, columns, or a timeline |
| `/budget` | Categories, line items, payments, per-head figures |
| `/vendors`, `/vendors/[id]`, `/vendors/contact-sheet` | Vendors, their contacts, notes and stage |
| `/moodboards`, `/moodboards/[id]` | Boards, sharing, Pinterest import, the clipper |
| `/guests`, `/guests/[id]`, `/guests/import`, `/guests/rank` | Guest table, detail, CSV import, ranking and cut lines |
| `/households/[id]`, `/households/new` | Household detail and answers |
| `/events`, `/questions`, `/questions/[id]/answers` | Events and types; RSVP questions and their results |
| `/invitations` (+ `/print`, `/save-the-date`) | Create, send, track, print QR codes |
| `/site` (+ `/theme`, `/preview`, `/history`, and content pages) | Website builder, theme, preview, versions |
| `/gifts`, `/gallery`, `/travel` | Gift registry, photos, travel |
| `/run-sheet`, `/run-sheet/people`, `/run-sheet/links` | Schedule, who's doing what, day links |
| `/shots`, `/shots/print` | The photographer's shot list |
| `/seating` | Seating plan (spec 75) for one event: Tables, then Seats |
| `/day` | The on-the-day master: readiness before, live during, summary after |
| `/settings`, `/settings/activity` | Wedding, account, people and access; the audit log |
| `/setup`, `/setup/plan` | No-wedding explainer; generate the timeline from the template |
| `/menu` | The phone's group pages |

Public pages (no account):

| Route | What it does |
| --- | --- |
| `/w`, `/w/[slug]`, `/w/[slug]/[household]` | Wedding website, and a household's own copy with RSVP |
| `/rsvp/[token]`, `/i/[token]` | RSVP and invitation links |
| `/registry/[slug]`, `/registry/claim/[token]` | Gift registry and a guest's claim |
| `/m/[token]` | A shared moodboard |
| `/d/[token]` | A helper's or vendor's day link, with the shot list for photographers |
| `/start`, `/login`, `/forgot-password`, `/reset-password`, `/privacy` | Sign-up, sign-in, privacy notice |

API routes are under `src/app/api/`: scheduled jobs in `cron/` (reminders, audit pruning, day links), exports, QR codes,
calendar files, the clipper, photos and `health`.

### Checks

```bash
npm run typecheck
npm test
npm run build
./scripts/verify-migrations.sh    # SQL suite on a throwaway cluster
./scripts/verify-bootstrap.sh     # bootstrap on a clean database
./scripts/verify-restore.sh       # a backup restores
```

The latest results are in "Recent sessions". None of these opens a browser, touches live Supabase or sends an email.

`npm run build` needs the three `NEXT_PUBLIC_*` variables set or it fails at
"Collecting page data" — the env validation is deliberate. Placeholders are
enough, and `.github/workflows/verify.yml` has the ones CI uses.

The SQL scripts build their own PostgreSQL cluster — no Docker, no network, no
Supabase CLI. **None may run as root** (`initdb` refuses), but that is not a
reason to skip them: in a container running as root,
`su postgres -c "cd $PWD && ./scripts/verify-migrations.sh"` works, because the
PostgreSQL package creates that user. CI runs all six.

### `scripts/verify-live.mjs` (partly tested)

The check the others can't do: they prove the migrations against a throwaway cluster that fakes `auth.users`,
`auth.uid()` and the three roles. This one asks the live project. No session has run it against live.

```bash
node scripts/verify-live.mjs      # needs the three keys, in env or .env.local
```

Read-only. It writes nothing, so it is safe to run at any time, including after
real guests have replied. It checks three things:

1. **The schema is there** — every table and view queried through PostgREST
   rather than read out of `information_schema`, because a table that exists
   but is not visible through the API is just as broken from the app's view.
2. **RLS denies the anon key** — the key that ships in the browser bundle.
   Nothing has ever confirmed the policies hold in a project where `anon` is a
   real role with a real JWT. If this fails, the guest list is readable by
   anyone who viewed the page source.
3. **The bootstrap ran** — wedding, collaborators, events, questions, content.

**What was tested, honestly:** the happy path against a mock PostgREST, and
three failure paths — missing environment, the anon key pasted into
`SUPABASE_SERVICE_ROLE_KEY`, and an unreachable project. That last one found a
real bug in the script (twenty sequential requests with no deadline meant a
typo'd URL hung instead of failing), now fixed with a preflight and a
ten-second timeout per request.

**What was NOT tested: check 2's failure path.** The mock that simulates a
leaking anon key could not be re-run — this sandbox kills background listeners
— so the detection logic is written but has never actually fired. **Exercise it
before trusting a green result from it**, per the rule in section 6 about
harnesses that cannot fail. The mock is straightforward to rebuild: serve
PostgREST-shaped JSON on a port, return rows for `guests` to the anon key, and
confirm the script exits non-zero.

---

## 3. Where this veered off the spec

### 3a. Decisions taken that the spec left open

| Decision | What was chosen | Why |
| --- | --- | --- |
| **Two cut lines, not one** | `weddings.cut_rank` (A/B) and `tier_b_rank` (B/C) | The spec asks for tiers A, B and C derived from "a stored cut line", singular. One line cannot produce three tiers. The second is nullable; null means one undivided waitlist. |
| **What counts as a seat** | Adults and children occupy seats; infants do not | Undefined in the spec, and both the venue and the caterer need a number. All four counts are exposed separately. |
| **Reminder cadence** | Never within 10 days; weekly cron, Tuesday 10:00 UTC | Not specified. Both are single constants. |
| **Rank collation** | `COLLATE "C"` on rank columns | Postgres and JavaScript both compare ranks; unpinned they disagree on case. |
| **Deleting an event** | Cascades to its RSVPs, with a confirmation | The alternative is orphaned answers to an event that is not happening. |
| **Numeric ages on import** | under 2 infant, under 18 child, else adult | `Age` is a mapped header and half the files that have it hold a number. Matches the seat rule above. |

### 3b. Deviations, including two reversals

- **Tokens are stored encrypted as well as hashed.** The amended spec said
  store only `token_hash`. That was a dead end for the product: the planner
  needs the link back, to paste into WhatsApp months later and to reprint a QR
  code without invalidating an invitation already in the post. So `invitations`
  carries `token_hash` (lookup) *and* `token_encrypted` (recovery, AES-256-GCM
  under a key derived from the same environment pepper). The security property
  is unchanged — the key is never in the database — but this is a real reversal
  and remains the deviation most worth scrutiny.

- **Sign-in is email + password, not a magic link.** Sessions 1–3 built
  passwordless sign-in on `supabase.auth.signInWithOtp`. First live testing in
  session 4 hit Supabase's default mailer rate limit — 2 emails/hour, shared
  across every OTP request — which made even the basic "sign in, click
  around" loop impractical before custom SMTP was configured. Replaced with
  `signInWithPassword` plus a `/forgot-password` → `/reset-password` recovery
  flow (still email-based, but a one-time setup step rather than every sign-in).
  `bootstrap.sql`'s instructions were updated to match: a password is set for
  each user in Authentication → Users, or left unset and picked up later via
  `/forgot-password`. Not yet exercised against the live project — see
  section 2.

- **The plus-one mechanism differs.** The spec says the flow "creates a real
  guest record from the supplied name, not a placeholder". What is built
  renames an existing record already flagged `is_plus_one`. The outcome matches
  the intent, but the planner has to allocate the slot first. Creating rows
  from the public endpoint was the less safe option.

- **Bulk invite moved.** The spec puts "bulk tag and bulk invite" on `/guests`.
  Bulk tagging is there; bulk invitation creation is on `/invitations`, because
  it needs the event checkboxes to be meaningful.

- **Import dedupe runs in JavaScript, not `pg_trgm`.** See 5.7.

### 3c. Spec items still not built

| Missing | Spec says | State |
| --- | --- | --- |
| **Saved views** | "Saved views" on `/guests` | Table, RLS policy and a per-collaborator privacy test exist. No UI. |

### 3d. Added beyond the spec

- **Transactional email and a cron in V1.** The original BRD said "no email
  integration" while also requiring invitations to be sent and non-responders
  chased. The amended spec resolved this; noted because it is the largest
  single addition.
- **`/setup`**, explaining the bootstrap step rather than a dead redirect.
- **Three verification scripts and CI**, none of which the spec asked for.
- **An answers view**, added session 5. Not a spec item, but flagged in every
  prior handoff as the biggest self-inflicted gap: custom RSVP answers were
  written by `rsvp.ts` and never read back anywhere in the planner. `/guests/[id]`
  now shows that guest's own answers (scope `guest`); `/households/[id]` shows
  the household's shared answers (scope `household`) once, not per member.
  `src/server/queries/questions.ts` embeds `rsvp_questions` on `rsvp_answers`
  through PostgREST — the new `RsvpAnswerRelationships` entry in
  `src/lib/types/database.ts` is what keeps that typed instead of resolving to
  `never` (see the trap in section 6, point 1). A deactivated question still
  shows its past answers, deliberately: `removeQuestion` deactivates rather
  than deletes for exactly this reason (section 5, point 9), and hiding the
  label here would silently orphan the answer it guards. Formatting (booleans
  as Yes/No, multi-select joined with commas) is `src/lib/answer-format.ts`,
  unit-tested directly per the `lib/` convention in section 8. Not yet seen
  rendered against real data — see section 2.

---

## 5. The nine things worth knowing before changing anything

**1. Tenancy is a foreign key, not a convention.** Every tenant table carries
`wedding_id`, every parent carries a redundant `unique (id, wedding_id)`, and
children reference `(parent_id, wedding_id)`. Attaching a guest in one wedding
to a household in another is a foreign key violation — even for the service
role, which bypasses RLS entirely. Add a table, add it to the `tenant_tables`
array in a new migration; that array is the whole cost of securing it.

**2. `households.rank` is `COLLATE "C"`, and that is load-bearing.** Ranks are
compared in Postgres and in JavaScript. JavaScript compares UTF-16 code units,
so `'B' < 'a'`; a Supabase project defaults to `en_US.UTF-8`, where the
opposite holds. Unpinned, the cut line would silently disagree with the dragged
order. There is an assertion guarding it.

**3. Ranks never end in `'0'`.** Nothing can sort between `"x"` and `"x0"`, so
a key ending in the minimum digit is a dead end. `src/lib/rank.ts` enforces it
and the tests hammer it. If you seed by hand, respect it.

**4. `tier` is not a column.** It is derived in `v_households` from rank
against the two cut lines. Moving a line re-tiers the whole waitlist with no
write. Do not add a `tier` column, however tempting. `src/lib/tier.ts`
duplicates the logic for optimistic drags only.

**5. Empty `Relationships` arrays break embedded selects silently.** PostgREST's
type parser resolves `guests(*, households(display_name))` through the
`Relationships` array in `src/lib/types/database.ts`. Leave it empty and the
embed resolves to `never` — which compiles fine and loses all type safety. Add
an embed, add its relationship.

**6. The service role client is a loaded gun.** `src/lib/supabase/admin.ts`
bypasses RLS. Its callers scope themselves because the
database will not: public pages (a token or slug resolved to one household,
board, day link or wedding), the scheduled jobs, storage, and making logins.
That file gives the reason for the main ones. Everything a signed-in
collaborator does goes through `src/lib/supabase/server.ts`.

**6b. Storage has no policies, so a path IS the tenancy check.** The
moodboards bucket is private and carries no RLS on `storage.objects` at all —
deliberately, because that is what keeps storage out of every migration and
keeps `verify-migrations.sh` working against bare PostgreSQL. What is left is
`storageObjectPath()` in `src/lib/moodboards.ts`, which takes uuids and throws
on anything else. No action, route or extension payload may supply a path, a
filename or an extension. Its unit tests are not decoration.

**7. Import dedupe runs in JavaScript, and that is a decision.** `0001` enables
`pg_trgm` and builds `guests_name_trgm_idx` for exactly this.
`src/lib/import/trigram.ts` reimplements pg_trgm's algorithm in memory instead,
because reaching the index means a similarity RPC, an RPC means a new
migration, and `0001`–`0004` are frozen — an import that cannot run until somebody pastes SQL
into a dashboard is an import nobody uses. A few hundred names against a few
hundred is milliseconds, behind a preview screen. **If the list ever runs to
thousands, or a second wedding shares the database, move it to the index** —
the index is there, and the thresholds are constants in that file.

**8. The import never merges, only skips.** A duplicate is reported with what
it matched and defaults to skip; the user flips it. Both mistakes are bad — a
wrongly skipped guest gets no invitation, a wrongly created one gets two place
cards — but only one is visible when it happens. A skipped row is on screen
with its reason; a duplicate created is discovered at the stationer's. Do not
add an auto-merge.

**9. Deleting an RSVP question destroys its answers.** `rsvp_answers` cascades
on the question's foreign key. `removeQuestion` counts answers first and
deactivates rather than deletes when there are any — the answers are the reason
the question existed. Anything offering to tidy up questions must keep that
check.

---

## 6. Traps that have already cost time

**An effect that changes its own dependency loops forever, silently (spec 70, session 68).** `BreadcrumbTitle` read
the shell's whole context value and set a title in it; the new title made a new value, which re-ran the effect.
No error, the screen looked right, and every click on the page waited behind the loop. Rules: a component that
writes to a context depends on the **setter** (`useCallback`/`useState` setters are stable), never on the context
object; a provider's `value` is `useMemo`'d; and a UI change is checked in a real browser by letting the page sit
idle and reading the script time (Chrome DevTools Protocol `Performance.getMetrics` → `ScriptDuration`). Stub-prop
renders and screenshots cannot see it.

**Supabase package version drift.** `@supabase/ssr` 0.5.2 passed
`SupabaseClient`'s generics in the order supabase-js used at 2.43; by 2.116
that order had changed, so every table in the app resolved to `never`. Nothing
failed — `never` is assignable to anything, so queries type-checked and casts
looked reasonable. `src/lib/types/guard.ts` now breaks the build if it happens
again. **Do not "simplify" that file away.**

The same class of bug appeared three times: the generic mismatch above,
`interface` row types (no implicit index signature, so they fail supabase-js's
`Record<string, unknown>` constraint — use type aliases), and empty
`Relationships`. All three failed silently. **When a Supabase query's types
look suspiciously permissive, check for `never` before trusting it.**

**A prefix rule that matched the wrong thing, silently.** The CSV importer read
the Side column with `/^(a|bride|...)/`, so "Aunt Margaret's lot" started with
`a` and became the bride's side — a third of a seating plan mislabelled with no
error anywhere. A unit test caught it before it ran on real data. Every value
parser in `src/lib/import/columns.ts` now matches exactly. **When parsing what
a human typed into a spreadsheet, exact beats clever: the wrong guess looks
right.**

**Two Supabase-managed objects that a migration must not touch.**
`storage.objects` (0013) and the `supabase_realtime` publication (0014) do not
exist on the bare PostgreSQL cluster `verify-migrations.sh` builds. The first
is handled by having no storage policies at all; the second by wrapping the
`alter publication` in an `if exists` guard, so it no-ops locally and works on
a real project. **Expect a third.** The rule: if Supabase creates the object,
a migration in this repo cannot assume it.

**`m.*` in a view is a trap for `create or replace view`.** `v_moodboards` was
first written as `select m.*, …`, which expands at definition time — so when
0014 added `moodboards.layout`, the new column landed in the MIDDLE of the
view's column list and the replace failed with "cannot change name of view
column". Views in this repo list their columns explicitly, and a later
migration appends at the END. This cost a build; it is in 0013's comments too.

**A guard written against the wrong error source, which therefore never
fired.** `/moodboards` 500'd on the live project with "Could not find the
table 'public.v_moodboards' in the schema cache". There WAS a guard meant to
degrade gracefully when a migration had not been applied — it checked for
PostgreSQL's `42P01`. But **the app does not talk to PostgreSQL, it talks to
PostgREST**, which reports a missing table as `PGRST205`. The guard looked
correct, read correctly, and was dead code in production. Worse, the
`/api/health` endpoint written to diagnose exactly this had the same bug and
would have reported the outage as an unrecognised error.

`src/lib/db-errors.ts` now owns that distinction (both codes, plus the
column-level ones a half-applied migration pair produces, plus a message
fallback) and is unit-tested against the real production log line. **When
writing a guard against a database error, check which layer the error comes
from** — `supabase/tests/*.sql` speak to Postgres directly and see 42P01; the
running app never does.

**Harnesses that cannot fail.** `verify-migrations.sh` briefly contained
`grep -E 'FAIL|ERROR' <<<"$out" && exit 1`, which returns non-zero whenever
grep finds nothing — the normal case. Under `set -e` that aborted the run after
the first test file while reporting success. `verify-live.mjs` had the same
shape of problem from the other direction: no request deadline, so a bad URL
hung rather than failed. **If you touch any verify script, make it fail on
purpose once and check that it says so.** One path in `verify-live.mjs` still
has not had that treatment — see section 1.

**An empty tool result read as an empty world.** Session 3 called
`list_projects`, saw one unrelated project, and reported that no wedding
project existed. It existed; the connector was scoped to another organisation.
**A tool that returns nothing is telling you about its own permissions as much
as about reality.** Say "nothing visible to this session", never "nothing
exists".

**Writing a spec is not permission to build it.** Session 11: asked for a
new feature spec, a session wrote one and then built the whole feature and
opened a PR in the same turn, before the planner had read a word of it. The
planner corrected this directly (see session 11's note near the top) — a
spec request gets a spec, nothing more, until the planner says to proceed.
Sessions 8–10 had already been quietly self-answering open questions and
building anyway when the planner hadn't weighed in; that was never actually
endorsed, it just hadn't been caught. **A spec with no reply yet is not a
green light, no matter how small the feature looks.**

---

## 7. Deliberate exceptions, so nobody "fixes" them

- **`rsvp_token_attempts` has no `wedding_id`.** A failed token lookup has no
  wedding to attribute itself to — that is the point of a throttle. No RLS
  policy; service role only.
- **The throttle fails open.** If the database errors while counting attempts,
  the request proceeds. A hiccup must not lock a guest out of replying, and a
  32-byte token is what is really doing the work.
- **`weddings` has no insert policy.** A collaborator inserting a wedding row
  would immediately lose access to it. Hence `bootstrap.sql` and `/setup`.
- **A malformed token and an unknown one produce the same page**, and invalid
  ids in an RSVP submission are dropped silently rather than rejected.
  Distinguishing them would confirm what exists.
- **`supabase/tests/fixtures/supabase_shim.sql` is a test fixture.** It fakes
  the Supabase-provided objects so migrations can be verified locally. Never
  paste it into a real project.
- **`supabase/seed.sql` creates two weddings.** The second exists so the
  tenancy tests have something they must not be able to see. Development only.
- **QR codes are served `no-store` and inlined as data URIs on the print
  sheet.** The image encodes the RSVP link, which is the household's only
  credential. A cached code outlives the invitation it belongs to — reissue one
  and a cached image still opens the old link. Do not add caching to
  `/api/qr`, and do not "optimise" the print sheet into `<img src="/api/qr/…">`:
  90 cards would become 90 requests, and the browser prints whatever arrived
  before the dialog opened.
- **The import re-parses the file on commit.** The browser sends the file text
  and the list of lines to skip — never the parsed guest rows. The server
  rebuilds the plan itself, so a tampered payload can skip rows but cannot
  invent a guest or reach another wedding.
- **A half-built choice question falls back to a text box.** A `single_select`
  with no options renders as text on the RSVP form rather than as nothing — but
  `coerceAnswer` still drops the answer, because an option not on the question
  is not a valid answer to it. The guest is not shown a dead control, and the
  caterer is not shown free text where a choice was meant.

---

## 8. Conventions

- **Migrations are append-only. That rule is now live.** They were edited in
  place during the build because nothing had ever run them for real. `0001` has
  now been applied to a real project, so `0001`–`0004` are frozen: editing one
  changes what a fresh database gets while leaving the live one untouched, and
  the two silently diverge. Add the next numbered migration, never edit an
  applied one. **One feature, one migration** — see `docs/specs/` — so a
  feature can ship without pulling another feature's tables in with it.
- **Every write is a server action** in `src/server/actions/`, returning
  `ActionResult` rather than throwing for expected problems.
- **Every read is in `src/server/queries/`**, wrapped in `cache()` so a layout
  and three components asking the same question cost one query.
- **Blank form field means null; absent key means untouched.** Collapsing the
  two is how a partial update silently wipes a column.
- **Pure logic lives in `src/lib/`, not beside the action that uses it.** A
  `"use server"` module may only export async functions, so anything worth
  unit-testing has to sit outside one — `src/lib/rsvp-answers.ts` was pulled out
  of the RSVP action for exactly that reason, and it guards a public endpoint.
  Put the rule in `lib/`, import it into the action, test it directly.

---

---

## 9. Open questions still blocking

None for the code. The pre-launch list (wedding date, RSVP lock, capacity, sending domain,
bootstrap, project organisation) is per-wedding settings or done now that the app is live; it is
kept in `history/sessions.md`. One worth closing when convenient: run
`node scripts/verify-live.mjs` once and record which migrations the live project actually has.
