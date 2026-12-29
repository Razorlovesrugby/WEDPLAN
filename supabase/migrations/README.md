# Migrations

Apply these **in numerical order**. Each one is a complete, self-contained SQL
script that can be pasted straight into the Supabase SQL editor.

| # | File | What it creates | Depends on |
| --- | --- | --- | --- |
| 1 | `0001_core_schema.sql` | Extensions, enums, 16 tables, indexes, constraints | — |
| 2 | `0002_row_level_security.sql` | `is_collaborator()`, RLS policies, grants | 1 |
| 3 | `0003_derived_views.sql` | `v_households`, `v_household_rsvp`, `v_wedding_stats` | 1, 2 |
| 4 | `0004_lists.sql` | Lists, sections, items, list templates, `v_timeline_items` | 1, 2, 3 |
| 5 | `0005_lists_status_assignment.sql` | Board status, one level of sub-items, recurrence, assignment | 1, 2, 3, 4 |
| 6 | `0006_reminders.sql` | `message_log.kind` gains `'digest'` | 1 |
| 7 | `0007_settings.sql` | One settings column | 1 |
| 8 | `0008_multi_cut_lines.sql` | Multi-cut guest lines | 1, 3 |
| 9 | `0009_run_sheet.sql` | Day-of run sheet | 1, 2 |
| 10 | `0010_budget.sql` | Budget categories and line items | 1, 2 |
| 11 | `0011_budget_manual_quantity.sql` then `0011_budget_manual_quantity_columns.sql` | Manual quantity × unit price costing basis (two-part — see below) | 10 |
| 12 | `0012_budget_tier_position.sql` | Budget's guest-population helper follows spec 5's tier rewrite | 8, 10 |
| 13 | `0013_moodboards.sql` | Moodboards | 1, 2 |
| 14 | `0014_moodboard_clipper.sql` | Pinterest import, right-click clipper | 13 |
| 15 | `0015_wedding_slug.sql` | `weddings.slug` | 1 |
| 16 | `0016_list_content_and_calculated_dates.sql` | Collaborator display names, notes-kind list sections, calculated due dates | 4, 5 |
| 17 | `0017_budget_section_links.sql` | `budget_item_sections`, `v_budget_item_tasks.link_source`, `v_timeline_items.list_icon` | 4, 5, 10, 16 |
| 18 | `0018_section_notes.sql` | `list_sections.notes` (free text per section); drops `list_sections.kind` and `list_section_kind` from 16 — see that file's own comment | 16 |
| 19 | `0019_budget_nzd_and_gst.sql` | Drops `fx_rates`, every `currency`/`fx_rate` column, and `weddings.base_currency` — budget is NZD only; adds `budget_items.gst_treatment` (a hardcoded 15% uplift when exclusive) | 10, 11, 17 |
| 20 | `0020_budget_allocations.sql` | `weddings.total_budget`, `allocation_pct` on categories and items, `v_budget_category_totals` | 10, 19 |
| 21 | `0021_budget_zero_is_not_a_figure.sql` | `create or replace` of `v_budget_items` — a typed 0 no longer outranks a real figure | 20 |
| 22 | `0022_household_slugs.sql` | `households.slug`/`slug_suffix`, their derivation and trigger, `household_slug_aliases`, `events.guest_note` | 1, 15 |
| 23 | `0023_per_event_invites.sql` | `guest_event_overrides`, `v_guest_event_invites`, `invitation_views`, recounted summary views | 1, 22 |
| 24 | `0024_block_audience.sql` | The `block_audience` enum, **alone** (the 55P04 rule) | 1 |
| 25 | `0025_site_blocks.sql` | `site_blocks`, `site_revisions` + pruning trigger, `song_requests`, the backfill from `site_content` | 24, and 17's `site_content` |
| 26 | `0026_dress_codes_and_travel.sql` | `dress_codes`, `dress_code_notes`, `events.dress_code_id`, `coach_runs.event_id` (and `v_coach_runs` recreated to carry it), `arrival_points`, four nullable columns on `transport_options`, and the dress-code backfill out of `site_blocks` payloads | 17, 25 |
| 27 | `0027_guest_participation.sql` | `song_votes` (household NOT NULL — a vote needs identity), `guest_notes`, and the composite unique `song_requests` needed to become a parent | 25 |
| 28 | `0028_editorial_default.sql` | Pins every existing wedding to the Script theme it was already rendering, so the code-level default could move to Editorial without restyling anybody | 1 |
| 29 | `0029_vendors.sql` | `vendor_stage`, `vendor_categories`, `vendors`, `vendor_contacts`, `vendor_notes`, the one-primary partial unique index, `budget_items.vendor_id`, `run_sheet_items.vendor_id`, `v_vendors`, and `v_budget_items` + `v_reminders_due` redefined to prefer the linked vendor's live name | 9, 10, 17, 20, 21 |
| 30 | `0030_gift_funds.sql` | `gift_funds` — a wedding list as two or three things worth saving towards. Money as integer minor units, `contribute_url` constrained to http(s) because it ends up in an `href` in front of every guest, and deliberately **no contributions ledger**: nothing here takes a payment, and the file's header says why an empty one would be worse than none | 14, 18 |
| 31 | `0031_save_the_date_views.sql` | `invitation_views.source` gains `save_the_date`; `v_household_rsvp` keeps invitation opens and save-the-date opens apart, appending `std_last_viewed_at` / `std_view_count` | 23 |
| 32 | `0032_site_asset_images.sql` | `site_assets` gains `variants` (the extra widths uploaded beside the original), `colour` (a placeholder tint) and `focal_x`/`focal_y` (where the subject is) — how to draw a photograph, never who may see it. Existing rows are untouched and keep rendering at one size | 27 |
| 33 | `0033_gift_bank_details.sql` | `gift_bank_details` — one row per wedding holding the couple's account name and number, a thank-you line and a note, behind the guest gift block's **Contribute** popup. Its own table, not columns on `weddings`, so an account number never rides along in a `weddings.*` read; the number is stored **digits only** (a check insists on 15 or 16) and grouped at render time. `gift_funds.target_minor` / `raised_minor` are kept and no longer read | 30 |
| 34 | `0034_save_the_date_tracking.sql` | `households.save_the_date_sent_at` (the "Save the Date Sent" tick) and `guests.unable_to_attend_at` / `_via` (a guest who told us at the save-the-date stage that they can't come — **not** an `rsvps` row, so no RSVP count moves). `guest_excluded_from_counts()` is the one place the headcount rule is written (flagged and no Yes yet); `v_guest_event_invites` gains `excluded_from_counts`, `v_household_rsvp` gains `std_sent_at` / `guest_total` / `unable_count`, and `v_households.seat_count`, `v_wedding_stats.outstanding_guests` and `budget_guest_population` stop counting a flagged guest. The guest stays invited | 22, 23, 31 |
| 35 | `0035_audit_log.sql` | `audit_log` (append-only, written only by a trigger), `audit_row()` attached to ~50 planner-authored tables, `prune_audit_log()` (retention). Secrets (bank details, token hashes) are redacted; `rank`/`sort_order`/`updated_at`-only updates write nothing. Spec 32. | 1, 2, 16 |
| 36 | `0036_seating.sql` | The seating plan (spec 33): `seating_plans` (room size, venue image, guests' reveal date — one per event), `seating_tables`, `seating_fixtures`, `seat_assignments` (one place per guest per event, one guest per chair, and a three-column FK so a table always belongs to the assignment's own event), `seating_rules` (together / apart / near / avoid_table / accessible), `seating_snapshots` (not audited — itself a copy). `take_seating_snapshot()` / `restore_seating_snapshot()` are SECURITY INVOKER, so they run under the caller's RLS; restore saves the replaced layout first and skips guests deleted since | 1, 2, 23, 35 |
| 37 | `0037_song_chart.sql` | `song_requests` gains `played_at` (stamped/cleared by a trigger that follows `status`), `couples_pick`, `catalogue_id` (iTunes trackId, digits only) and `artwork_url` (checked to Apple's `*.mzstatic.com` image host, and only ever served through `/api/song-art`). A partial unique index on `(wedding_id, catalogue_id)` makes two picks of the same track one row. Spec 34 | 25, 27 |
| 38 | `0038_registry_asset_kind.sql` | `site_asset_kind` gains `registry`, **alone** (the 55P04 rule) so registry photographs never appear in the Gallery block. Spec 36 | 17 |
| 39 | `0039_registry.sql` | The gift registry (spec 36): `registry_settings` (on/off, open/closed, hero, thanks, look), `registry_shipping` (its own table, never in `weddings.*`), `registry_items` (http(s)-only link, integer-minor NZD price, quantity, owner-set specs, soft delete), `registry_tags` + `registry_item_tags`, `registry_claims` (closed to `anon`; a hashed undo token; soft release), `v_registry_items` (the one definition of `remaining`), and two service-role functions: `claim_registry_item()` locks the item row so two visitors can't both take the last one, `release_registry_claim()`. Audited; the token hash and the address are redacted. Run **after** 0038 has committed | 17, 25, 35, 38 |
| 40 | `0040_guest_questions.sql` | `guest_questions` — the wedding site's "Ask a question" form under the FAQ. Private to the couple (never shown to other guests), so no approval rung: new → answered / dismissed. `household_id` set when sent from a household's own page. Optional `contact` is redacted in the audit log. Audited | 1, 2, 27, 35 |
| 41 | `0041_events_is_main.sql` | `events.is_main` — which events count as "the wedding" for a guest who says yes to one and no to another (added to this table in session 44; it was missing). | — |
| 42 | `0042_registry_contribute.sql` | `registry_settings.contribute_position` (`off`/`above`/`below`, check-constrained text), `contribute_heading`, `contribute_text`, `contribute_button_only`. Replaces `show_funds`, which is **kept and no longer read**; registries that had it on become `below`. Spec 38. | 39 |
| 43 | `0043_people.sql` | `people` (a name, optionally a login and an access level; soft delete), `list_items.assigned_person_id` with a check that a task has at most one of that and `assigned_to`; audited. `access` is text with a check, not an enum value. Spec 39 part B. | — |
| 44 | `0044_planner_access.sql` | `can_plan()`, `planner_table_access` (one row per table: write / read / denied / global), the additive `*_planner_*` policies generated from it, and `v_wedding_basics` (the wedding row without `total_budget`). **The planner is not a `collaborators` row and no existing policy is touched.** A new table must be added to `planner_table_access` or `25_planner_access.sql` fails. Spec 39 part C. | 43 |
| 45 | `0045_onboarding_timezone_currency.sql` | `weddings.currency` (a symbol only, three uppercase letters, default NZD; never converts), `v_wedding_basics` recreated with it appended, `create_wedding()` (service-role only, SECURITY INVOKER; the one way a wedding is made, by `/start` and by `bootstrap.sql`; no site rows: the builder's empty state offers starter layouts), and `change_wedding_timezone()` (keeps planner-entered wall-clock times as typed). No new table. Spec 40. | 41, 44 |
| 46 | `0046_registry_use_site_theme.sql` | `registry_settings.use_site_theme` (default off): the registry page follows the invitation's theme. Spec 44. | 39 |
| 47 | `0047_rsvp_answers_upsert_keys.sql` | Plain unique indexes on `rsvp_answers (question_id, guest_id)` and `(question_id, household_id)`. The RSVP form's upserts need them; with only 0001's partial indexes every answer save failed (42P10) and nothing was stored. No new table. Spec 49. | 1 |
| 48 | `0048_run_sheet_one_timeline.sql` | Run sheet becomes one timeline: stored `starts_at`/`ends_at`, optional `predecessor_id` + `offset_minutes`, `run_sheet_item_assignees` (four sources), save/shift/delete functions, overlap view. Replaces tracks, pinning, owner text and `vendor_id`. Spec 50. | 1 |
| 49 | `0049_event_types_and_features.sql` | `event_types` (nine seeded built-ins per wedding), `events.type_id` + `asks_rsvp`/`has_seating`/`guest_facing` with backfill and checks, `seed_event_types()`, `create_wedding()` seeds them, the three RSVP views ignore events that don't ask. Spec 51. | 36, 44, 45, 48 |
| 50 | `0050_day_links.sql` | `day_links`, `day_link_devices`, append-only `day_activity`, per-assignee task state and "Got it" columns, task content (instructions, address, critical, contact, steps/bring list, ticks), `day_contacts`, `day_info_sections`, phone and email on `people`. Spec 54, first part (see its build status). | 43, 44, 48 |
| 51 | `0051_day_links_rest.sql` | Rest of spec 54's schema: reference photos (`run_sheet_item_files`), helper photo path, groups and members, leads and open tasks (`claim_open_task()`), announcements and their reads, push subscriptions, the reminder log, cues, module columns, `weddings.day_before_email`. Specs 52, 53, 55 move up one number. | 50 |
| 52 | `0052_shot_list.sql` | `shot_sections`, `shots`, `shot_people`, the `shot_kind` / `shot_status` enums, and `guests.relationship` / `photo_path` / `vendor_note`. Spec 52. | 43, 44, 48, 50 |
| 53 | `0053_seating_workspace.sql` | `seating_state()` / `seating_state_hash()` / `restore_seating_state()` (undo and redo guard), `take_seating_snapshot` pruned to the newest 30 automatic and `restore_seating_snapshot` rebuilt on them, `guests.needs_highchair` / `uses_wheelchair`, `seating_chairs_blocked`, `seating_checkins`. Spec 53. | 36, 44, 52 |
| 54 | `0054_day_master.sql` | `collaborators.day_alerts`, `people.day_alerts`, `weddings.day_lead_person_id` / `day_lead_user_id` (one at most), `v_wedding_basics` gains the day lead, `set_my_day_alerts()`. Spec 55. | 43, 44, 45, 50 |
| 55 | `0055_venue_designer_enums.sql` | The new `seating_table_shape` and `seating_fixture_kind` values, **alone** (the 55P04 rule). Spec 57. | 36 |
| 56 | `0056_seating_layouts_and_spaces.sql` | `seating_layouts` and `seating_spaces`; every event with seating gets one live layout and one space, and its tables, fixtures and seats are pointed at them (no audit rows, no `updated_at` change). Spec 57. | 36, 53, 55 |
| 57 | `0057_venue_designer.sql` | Table styles, the couple's own décor, marquee templates, final item counts, share links; menu, service style and settings on `seating_plans`; `seating_state()` / `restore_seating_state()` version 2. Spec 57. | 53, 56 |
| 58 | `0058_guest_dietary_needs.sql` | `guest_dietary_needs` (structured tags beside the free-text note). Spec 57 Part H. | 1 |
| 59 | `0059_seating_drafts.sql` | One seat per guest per layout, the room on the space, `v_live_seat_assignments` / `v_live_seating_tables`, state / hash / restore / snapshots per layout, `seating_try_layout()`, `seating_make_live()`. Spec 57 Part G. | 56, 57 |
| 60 | `0060_seating_large_blocks.sql` | Ceremony rows and banquet runs may seat up to 400. Spec 57. | 36 |
| 61 | `0061_seating_share_check.sql` | `seating_share_check()` (security definer, service role only) and a passcode lockout on share links. Spec 57 E.3. | 57 |
| 62 | `0062_seating_canvas_round_two.sql` | `seating_tables.table_items` / `locked`, `seating_fixtures.locked` / `z`, `seating_table_styles.item_rules`; `restore_seating_state()` carries them; `seating_apply_items()` does a whole move, resize, copy, delete, stamp, lock or reorder in one transaction, refusing a stale position (spec 60 A.5, E.2). Specs 59 D and E, 60 A. | 53, 57, 59 |
| 63 | `0063_seating_stale_caller_hint.sql` | Diagnostic only: `seating_caller_hint()`, and `seating_apply_items()` (0062's, unchanged) now puts the caller's user agent, forwarded address and account id in the `seating_stale` error detail so the Postgres log shows who sent it. No behaviour change. | 62 |
| 64 | `0064_drop_seating_apply_items.sql` | Drops `seating_apply_items()` and `seating_caller_hint()`. Records the planner's hand drop on live (2026-12-26), which stopped an unknown once-a-second caller. The Room view's drag, resize, copy, delete, stamp, lock and reorder stop working. Spec 74 step 1. | 62, 63 |
| 65 | `0065_remove_seating.sql` | Drops every old seating table, view, function and enum, with their data; `change_wedding_timezone()` redefined without `seating_plans`; `seating` taken out of day links' modules. Keeps `has_seating`, `coach_seats`, guests' highchair and wheelchair, audit rows. **Apply only after the code without the old seating is deployed.** Spec 74 step 3. | 64 |
| 66 | `0066_seating.sql` | The new seating plan: `seat_tables` (shape, seats per side, size, place), `seat_guests` (one seat per guest per event, one guest per seat), `seat_save()` (one change, all or nothing, SECURITY INVOKER), and triggers that refuse a seat the table doesn't have and unseat guests when a table loses seats. Audited; planner may write. Independent of 65. Spec 75. | 1, 2, 23, 35, 44 |

Then run **`../bootstrap.sql`** to create your own wedding and attach yourselves
to it. That step is not optional — the app shows nothing until it has a wedding
with a collaborator row.

**This table must stay in sync with the files in this directory.** A stale
table that stops short of the newest migration is exactly how a column like
`list_sections.kind` (added in `0016`) ends up missing from a real project —
whoever applied migrations by hand followed this list and stopped where it
stopped. Add a row here in the same commit that adds a migration file.

*It went stale anyway.* It stopped at `0019` while the directory held files
through `0025`, and was brought back into line when `0026`–`0028` landed — so
anybody who applied migrations by hand from this list between sessions 23 and
29 is missing six of them, `0020` onwards. Check what a project actually has
before assuming: `select count(*) from information_schema.columns where
table_name = 'events' and column_name = 'dress_code_id'` answers it for the
newest, and the "What success looks like" queries below answer the rest.

---

## Applying them by hand

In the Supabase dashboard → **SQL Editor**:

1. Open `0001_core_schema.sql`, copy the whole file, paste, **Run**.
2. Repeat for every other file above, **in numerical order** (including both
   halves of `0011`, in order), ending with the highest-numbered file in this
   directory.
3. Open `../bootstrap.sql`, edit the four values at the top, paste, **Run**.

Run them one file at a time and read the result before moving on. Each script
is written to fail loudly rather than half-apply, so if a step errors, do not
run the next one — fix that step first.

**After a migration adds a column or table, the app may still 404 it as
"Could not find the '…' column … in the schema cache" for a few moments.**
PostgREST caches the schema and only reloads on its own `LISTEN`/DDL hook,
which can lag right after a dashboard paste. If it doesn't clear on its own,
Dashboard → **Settings → API → Reload schema** (or `NOTIFY pgrst, 'reload
schema';` from the SQL editor) forces it. This is also exactly what you'll
see if the migration itself failed partway (e.g. the enum error below) —
check `select column_name from information_schema.columns where
table_name = 'budget_items'` first to confirm the column actually exists
before reloading the cache.

**A file whose number has two parts (e.g. `0011_budget_manual_quantity.sql`
and `0011_budget_manual_quantity_columns.sql`) must be pasted and run as two
separate steps, in that order.** The SQL editor sends a whole pasted script
as one multi-statement query, which Postgres runs as a single implicit
transaction — and a query added by `alter type ... add value` can't be used
anywhere else in that same transaction (`55P04 unsafe use of new value`,
with a hint that new enum values must be committed first). Splitting the
enum add into its own file/paste is how this schema avoids that error;
running both halves in one paste reproduces it.

### What "success" looks like

After `0003` (before `0004`, if you're checking incrementally):

```sql
-- 16 tables
select count(*) from information_schema.tables
 where table_schema = 'public' and table_type = 'BASE TABLE';

-- every one of them with RLS enabled
select tablename from pg_tables
 where schemaname = 'public' and not rowsecurity;   -- expect zero rows

-- three views
select table_name from information_schema.views where table_schema = 'public';
```

After `0004`: 4 more base tables (`list_templates`, `lists`,
`list_sections`, `list_items`) and a fourth view, `v_timeline_items`. Still
zero rows from the RLS query above — `list_templates` is reference data
with a read-only policy, not an exception to "every table has RLS."

After `0005`: same 20 tables and 4 views — it only adds columns, a new enum
(`list_item_status`), constraints, indexes and triggers to `list_items`, and
replaces `v_timeline_items` (views carry no data, so redefining one is
additive the same way a new column is). Run
`select count(*) from public.list_items where status is null` afterwards;
expect `0`.

**If you generated `list_templates` content before running `0005`, run
`node scripts/seed-templates.mjs` again afterwards** — it upserts on `key`,
so re-running it is always safe and picks up the restructured
`task-timeline.json` payload.

After `0006`: one new enum value, nothing else — same 20 tables, same 4
views. `select enum_range(null::public.message_kind)` should include
`digest`.

After the bootstrap, signing in with your email should show an empty dashboard
rather than a redirect loop.

---

## Applying them with the CLI instead

```bash
supabase db reset     # local: migrations + seed, from scratch
supabase db push      # hosted: applies anything not yet recorded
```

The numeric prefix **is** the migration version as far as the CLI is concerned.
Supabase's own convention is a timestamp (`20260914120000_name.sql`), and if you
later run `supabase migration new` it will create one of those. That is fine —
`0001` sorts before `2026…`, so new timestamped migrations still apply after
these three.

---

## Rules from here on

**Once these have been applied to a real project, migrations are append-only.**
Add the next numbered migration, never edit one already applied. Editing an
applied migration means the database and the repository disagree, and
nothing will tell you.

They were edited in place during the build because nothing had ever run them for
real. That stops the moment you run step 1 above.

**Adding a tenant table means two edits, not one.** Create it in your new
migration with the composite-FK pattern (`wedding_id`, a redundant
`unique (id, wedding_id)` on the parent, and a child FK on
`(parent_id, wedding_id)`), then add its name to the `tenant_tables` array in a
new migration that re-runs the policy loop from `0002`. A tenant table without a
policy is readable by anyone with a session.

---

## Verifying without touching a real project

```bash
./scripts/verify-migrations.sh
```

Builds a throwaway PostgreSQL cluster, applies a small shim for the Supabase
objects that do not exist locally (`auth.users`, `auth.uid()`, the `anon`,
`authenticated` and `service_role` roles), applies every migration and the seed,
then runs the assertions in `../tests/`. No Docker and no network. It must not
run as root, because `initdb` refuses.

`tests/fixtures/supabase_shim.sql` is a **test fixture only**. Never paste it
into a real project — Supabase provides those objects itself.

---

## `seed.sql` is development data

It creates two weddings, a dozen households and a second couple who exist only
so the tenancy tests have something they must not be able to see. Useful
locally; do not paste it into the project you are going to send real
invitations from. Use `bootstrap.sql` instead.
