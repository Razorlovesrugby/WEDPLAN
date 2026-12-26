-- 0065_remove_seating.sql  (spec 74 step 3)
--
-- Removes the old seating plan: every table, view, function and enum, and all
-- their data, for every wedding. The planner asked for this and said the data
-- can go (spec 74 §1, §4). There is no backfill and no archive.
--
-- APPLY ONLY AFTER the app code without the old seating is deployed (spec 74
-- §5). The code before it reads these tables on guest pages, day links and the
-- seating screen, and breaks the moment they are gone.
--
-- Every object is dropped by name, without cascade, so anything not listed that
-- still depends on one stops this migration instead of disappearing with it.
-- Triggers, indexes, policies and audit triggers go with their tables.
--
-- Kept on purpose: coach_seats (transport); events.has_seating and
-- event_types.has_seating (the new seating, spec 75, uses them to choose which
-- events have a plan); guests.needs_highchair and guests.uses_wheelchair (guest
-- data); audit_log rows that recorded seating changes (history).
--
-- Storage: background images in the moodboards bucket under seating/ are not
-- touched here; delete that folder in the dashboard (spec 74 §3.6).

-- ---------------------------------------------------------------------------
-- 1. Functions outside seating that used it
-- ---------------------------------------------------------------------------
-- change_wedding_timezone() (0048) also moved seating_plans.reveal_at. Postgres
-- does not check a PL/pgSQL body when a table it names is dropped, so without
-- this every timezone change would fail. 0048's function, less that statement.
create or replace function public.change_wedding_timezone(p_wedding_id uuid, p_timezone text)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_old text;
begin
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'change_wedding_timezone: unknown timezone %', p_timezone;
  end if;

  select timezone into v_old from public.weddings where id = p_wedding_id for update;
  if v_old is null then
    raise exception 'change_wedding_timezone: no such wedding';
  end if;
  if v_old = p_timezone then
    return;
  end if;

  update public.weddings
     set rsvp_lock_at = (rsvp_lock_at at time zone v_old) at time zone p_timezone,
         timezone     = p_timezone
   where id = p_wedding_id;

  update public.events
     set starts_at = (starts_at at time zone v_old) at time zone p_timezone,
         ends_at   = (ends_at   at time zone v_old) at time zone p_timezone
   where wedding_id = p_wedding_id
     and (starts_at is not null or ends_at is not null);

  update public.run_sheet_items
     set pinned_at = (pinned_at at time zone v_old) at time zone p_timezone,
         starts_at = (starts_at at time zone v_old) at time zone p_timezone,
         ends_at   = (ends_at   at time zone v_old) at time zone p_timezone
   where wedding_id = p_wedding_id;

  update public.coach_runs
     set departs_at = (departs_at at time zone v_old) at time zone p_timezone
   where wedding_id = p_wedding_id and departs_at is not null;

  update public.coach_stops
     set pickup_at = (pickup_at at time zone v_old) at time zone p_timezone
   where wedding_id = p_wedding_id and pickup_at is not null;
end;
$$;

revoke all on function public.change_wedding_timezone(uuid, text) from public, anon;
grant execute on function public.change_wedding_timezone(uuid, text) to authenticated, service_role;


-- ---------------------------------------------------------------------------
-- 2. Views
-- ---------------------------------------------------------------------------
drop view public.v_live_seat_assignments;
drop view public.v_live_seating_tables;

-- ---------------------------------------------------------------------------
-- 3. Tables, children first (their triggers, indexes and policies go too)
-- ---------------------------------------------------------------------------
drop table public.seat_assignments;
drop table public.seating_chairs_blocked;
drop table public.seating_checkins;
drop table public.seating_rules;
drop table public.seating_snapshots;
drop table public.seating_share_links;
drop table public.seating_item_counts;
drop table public.seating_fixtures;
drop table public.seating_tables;
drop table public.seating_custom_items;
drop table public.seating_marquees;
drop table public.seating_table_styles;
drop table public.seating_spaces;
drop table public.seating_layouts;
drop table public.seating_plans;

-- ---------------------------------------------------------------------------
-- 4. Functions (the trigger functions are free once their tables are gone)
-- ---------------------------------------------------------------------------
drop function public.restore_seating_snapshot(uuid, uuid);
drop function public.restore_seating_state(uuid, jsonb, text, uuid);
drop function public.seat_assignment_defaults();
drop function public.seating_first_space(uuid);
drop function public.seating_item_defaults();
drop function public.seating_live_layout(uuid);
drop function public.seating_make_live(uuid, uuid);
drop function public.seating_plans_layout();
drop function public.seating_share_check(text, text);
drop function public.seating_state(uuid, uuid);
drop function public.seating_state_hash(uuid, uuid);
drop function public.seating_try_layout(uuid, uuid, text);
drop function public.take_seating_snapshot(uuid, text, boolean, uuid, uuid);

-- ---------------------------------------------------------------------------
-- 5. Enums
-- ---------------------------------------------------------------------------
drop type public.seating_table_shape;
drop type public.seating_fixture_kind;
drop type public.seating_rule_kind;

-- ---------------------------------------------------------------------------
-- 6. Registries and stored keys
-- ---------------------------------------------------------------------------
delete from public.planner_table_access
 where table_name in ('seat_assignments', 'seating_chairs_blocked', 'seating_checkins', 'seating_rules',
                      'seating_snapshots', 'seating_share_links', 'seating_item_counts', 'seating_fixtures',
                      'seating_tables', 'seating_custom_items', 'seating_marquees', 'seating_table_styles',
                      'seating_spaces', 'seating_layouts', 'seating_plans');

-- The day-link seating module is gone; a link that had it shows its other modules.
update public.day_links set modules = array_remove(modules, 'seating') where 'seating' = any(modules);
