# Feature spec: Remove the seating plan, completely

**Status: built 2026-12-26 (session 70), on `claude/gifted-knuth-ac31sl`. Step 1 (`0064`) applied to live by the
planner. Steps 2 (code) and 3 (`0065`, written, not applied) done in the repo; step 4 (storage) is the planner's; step 5
(docs) done.** "Build both specs" came with no answers, so every question took its recommendation, except Q2 (see Build
status).

**Followed by:** a seating design of the planner's own, later (spec 75 is Claude's proposal, not built). Spec 73 is dropped. **Retires:** specs 33, 53 (seating parts, including Part I),
57, 59, 60, 65 and 71 (seating by clicking a chair). **Related:** spec 72 (database CPU saturation; currently filed as
`71-database-cpu-saturation.md`).
**Migrations:** two, append-only: `0064` (drop the function the unknown caller hits) and `0065` (drop everything else).
**Data:** every seating row in live is deleted, permanently. The planner has said so (§1).

## 1. What was asked

The planner's words: delete everything to do with the seating plan, "the function, the db table, everything". They do
not use it, and the data in it can go. They want it gone, and gone is also the way to stop the `seating_stale` errors.

## 2. Why this also stops the errors

- Every `seating_stale` error is a call to `seating_apply_items`. Once the function is dropped, PostgREST answers
  "function not found" (404) from its own schema cache, and the call does no work in Postgres: no lock, no row read,
  no error logged in Postgres.
- It does **not** stop the sender. It keeps sending requests until it is found or its login stops working; they show
  in the API logs as 404s on `/rest/v1/rpc/seating_apply_items`. Signing the planner's account out of all sessions
  (Supabase Auth) stops a sender that holds an old login. Spec 72 keeps the hunt for the sender.
- This is why §5 drops the function first, on its own, before the larger removal.

## 3. What goes

### 3.1 Screens and routes

| Route | After |
| --- | --- |
| `/seating` | 404 |
| `/events/[id]/seating`, `/events/[id]/seating/print` | 404 |
| `/p/[token]`, `/p/[token]/print` (share link with passcode) | 404; removed from `src/lib/public-paths.ts` |
| Day link seating module (spec 53 Part I) | gone; day links show only their other modules |
| Guest's own page "where you're sitting" after the reveal date | gone |
| Wedding website seating block | gone; a saved block of that type renders nothing |

### 3.2 App code (about 25,000 lines)

Deleted whole:

- `src/components/seating/` (52 files)
- `src/lib/seating/` (47 files, tests included)
- `src/server/actions/seating.ts`, `seating-items.ts`, `seating-layouts.ts`, `seating-library.ts`,
  `seating-module.ts`, `seating-service.ts`, `seating-share.ts`, `seating-spaces.ts`, `seating-styles.ts`,
  `seating-workspace.ts`
- `src/server/queries/seating.ts`, `seating-public.ts`
- `src/server/seating-layout.ts`, `src/server/seating-share.ts`
- `src/components/day-link/seating-module-screen.tsx`
- `src/app/(planner)/seating/`, `src/app/(planner)/events/[id]/seating/`, `src/app/p/`

Edited to take seating out:

| File | Change |
| --- | --- |
| `src/lib/nav-groups.ts` (+ test) | drop the Seating entry |
| `src/lib/planner-routes.ts`, `src/lib/breadcrumb.test.ts` | drop `seating` routes |
| `src/lib/command-palette.ts` (+ test), `src/components/shell/command-palette.tsx`, `nav-icon.tsx` | drop seating items and icon |
| `src/lib/shortcuts.ts` | drop the seating undo and redo lines |
| `src/lib/day-links/modules.ts` (+ test), `src/components/day-link/modules.tsx`, `dispatch.ts` | drop the seating module; an unknown module key stored on a link is ignored |
| `src/lib/site/blocks.ts`, `block-fields.ts`, `src/components/site/blocks/render.tsx`, `src/server/queries/site-render.ts` | drop the seating block and the guest's table lookup; an unknown block type renders nothing |
| `src/app/api/export/[kind]/route.ts` | drop the `seating` export kind |
| `src/app/(planner)/vendors/[id]/page.tsx`, `guests/[id]/page.tsx` | drop their seating sections and wording |
| `src/components/day-master/day-master.tsx`, `src/server/queries/day-master.ts` | drop seating from the day master |
| `src/lib/events/types.ts` (+ test), `src/server/actions/events.ts`, `event-types.ts`, `src/components/invitations/events-editor.tsx`, `event-types-panel.tsx` | drop the "has seating" flag (Q2) |
| `src/server/actions/dietary.ts` | drop `revalidatePath("/seating")` |
| `src/app/privacy/page.tsx` | drop the seating and supplier-share wording (Q5) |
| `src/app/(planner)/settings/page.tsx` | drop "the seating plan" from the export list |
| `src/lib/types/database.ts` | drop the seating tables, views, functions and enums |
| `src/lib/dietary.ts`, `src/lib/import/columns.ts`, `src/lib/guest-table.test.ts` | comments and test names only |

Done means `grep -rniE "seating|seat_assign" src` finds nothing except `coach_seats` (transport, §3.4).

### 3.3 Database: dropped

**Migration `0064_drop_seating_apply_items.sql`** (first, on its own):
`seating_apply_items(uuid, uuid, text, jsonb, uuid)`, `seating_caller_hint()`.

**Migration `0065_remove_seating.sql`** (after the code in §3.2 is deployed):

- Views: `v_live_seat_assignments`, `v_live_seating_tables`.
- Functions: `restore_seating_snapshot`, `restore_seating_state`, `seat_assignment_defaults`, `seating_first_space`,
  `seating_item_defaults`, `seating_live_layout`, `seating_make_live`, `seating_plans_follow`, `seating_plans_layout`,
  `seating_share_check`, `seating_state`, `seating_state_hash`, `seating_try_layout`, `take_seating_snapshot`.
- Tables, children first: `seat_assignments`, `seating_chairs_blocked`, `seating_checkins`, `seating_rules`,
  `seating_snapshots`, `seating_share_links`, `seating_item_counts`, `seating_fixtures`, `seating_tables`,
  `seating_custom_items`, `seating_marquees`, `seating_table_styles`, `seating_spaces`, `seating_layouts`,
  `seating_plans`. Their triggers, indexes, policies and audit triggers go with them.
- Enums: `seating_fixture_kind`, `seating_rule_kind`, `seating_table_shape`.
- Columns: `events.has_seating`, `event_types.has_seating` (Q2).
- Rows: the seating entries in `planner_table_access`; `'seating'` removed from every `day_links.modules` array.
- Each object is dropped by name, **no `cascade`**, so anything not listed here that still depends on one fails the
  migration in the SQL suite instead of vanishing quietly.

### 3.4 Database: kept

- `coach_seats` (transport, not seating).
- `guests.needs_highchair`, `guests.uses_wheelchair`: guest data, shown on the guest form (Q3).
- `audit_log` rows that recorded seating changes: history, kept (Q4).

### 3.5 Traps found (functions outside seating that use it)

Postgres does not check a PL/pgSQL function's body when a table it uses is dropped. These would break only when run:

- **`change_wedding_timezone`** (latest in `0048`) updates `seating_plans.reveal_at`. After the drop, changing a
  wedding's timezone fails. `0065` redefines it without that statement.
- **`create_wedding`** (latest in `0049`) inserts `has_seating` into `events`. If the column goes (Q2), sign-up at
  `/start` fails. `0065` redefines it without the column.
- At build, search every migration's **latest** definition of every function for `seat` to catch any other.

### 3.6 Storage

Background images were uploaded to the private `moodboards` bucket under `seating/<wedding>/<event>/`. Delete that
folder in the Supabase dashboard (Storage) after `0065`. No migration touches storage.

## 4. Data loss

Deleted for good, for every wedding: tables, chairs, guest seat assignments, reveal dates, share links and passcodes,
snapshots, rules, check-ins, styles, custom items, marquees, background images. A guest who could see their table
can't any more. A supplier with a share link gets a 404. No backfill, no archive, unless Q1 says otherwise.

## 5. Order (this order matters on live)

1. **`0064`** (the planner applies by hand). **Done 2026-12-26:** dropped by hand on live at 01:34 UTC; the
   once-a-second `seating_stale` calls stopped at that moment (the planner's log export); the repo's `0064` records
   it, and the SQL suite checks both functions are gone. The room view's drag and resize stop working; the planner doesn't use
   them. The errors stop in Postgres at once.
2. **Code removal (§3.2)**, one commit, deployed. The app no longer reads any seating table.
3. **`0065`** (the planner applies by hand), **only after step 2 is live.** Applying it first breaks every page that
   still reads seating, including guest pages.
4. Storage folder deleted (§3.6).
5. Docs: specs 33, 53, 57, 59, 60, 65, 71, 73 marked "removed by spec 74" in `docs/specs/README.md`; HANDOFF updated.

## 6. Done means

- `npm run typecheck`, `npm test`, `npm run build` pass.
- `./scripts/verify-migrations.sh` applies `0001` to `0065` on an empty database, and its checks show
  `change_wedding_timezone` and `create_wedding` still run.
- The grep in §3.2 is clean.
- Headless Chromium: `/seating` and `/p/anything` return 404; the guest page, a day link and the wedding website
  render with no seating.
- **Not verifiable from a session:** live. The planner checks, after step 1, that `seating_stale` stops in the
  Postgres logs and that CPU drops; after step 3, that sign-up, timezone change, guest pages and day links work.

## 7. Open questions

1. **Keep a copy first?** Download the seating CSV (`/api/export/seating`) before step 2, or delete with no copy
   (as asked)?
2. **`has_seating` on events and event types:** drop the columns (recommended, with `create_wedding` redefined), or
   leave them unused?
3. **Highchair and wheelchair on guests:** keep (recommended, it's guest data) or drop?
4. **Audit log rows about seating:** keep (recommended) or delete?
5. **Privacy notice:** remove the seating and supplier-share sentences (recommended), or leave them?
6. ~~Ship `0064` now on its own?~~ Done 2026-12-26.

## Build status (2026-12-26, session 70)

- **Answers used:** Q1 no copy (as asked); Q2 **`has_seating` kept**, a change from the recommendation: it stays
  for a future seating design, so `create_wedding` is untouched and the event editor's switch stays (it does nothing
  until seating returns; the event list's "Seating →" link is gone); Q3 kept;
  Q4 kept; Q5 the supplier-share sentence removed (the general "seat you next to people you know" line stays).
- **Code:** every file in §3.2 deleted; the seating day-link module, the site's "your table" block, the seating export,
  the vendor page's seating section, `/p`, the designer palette commands and the day-master seating feed taken out.
  The Seating nav entry, its route and icon are gone too.
- **`0065`:** as §3.3, plus `change_wedding_timezone()` redefined without `seating_plans` (§3.5) and `seating` taken out
  of `day_links.modules`. No cascade: a missed dependency fails the migration instead of dropping something else.
- **SQL tests** 19, 33, 35, 36, 37, 39 and 40 deleted; 18 and 38 trimmed. `verify_migrations_applied.sql` covers `0065`
  and marks the old seating rows "not checkable" once `seating_plans` is gone.
- **Order on live:** deploy this branch; apply `0065`; delete `seating/` in the `moodboards` bucket.
- **Verified:** typecheck, unit tests, SQL suite (`0001`–`0065`), build. **Not verified:** live; the planner checks that
  sign-up, timezone change, guest pages and day links work after `0065`.
