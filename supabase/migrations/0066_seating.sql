-- 0066_seating.sql  (spec 75: seating, from scratch)
--
-- The new seating plan: an event's tables, and who sits on which seat. Two
-- tables and one save function. Nothing here reads or replaces an old seating
-- table, so it can be applied before or after 0065.
--
-- A table's seats are counts per side, in `sides`:
--   round  r                     around the table
--   long   a, b, y, z            its two long sides, then its two ends (0 or 1)
--   u      lo, to, ro, li, ti, ri  three joined tables (left, top, right),
--                                each with outside (o) and inside (i) seats
--
-- No stale check and no retry: last write wins. The one real clash, two guests
-- on one seat, is a unique constraint, deferrable so a swap can pass through it.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
create function public.seat_sides_ok(p_shape text, p_sides jsonb)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select jsonb_typeof(p_sides) = 'object'
     and not exists (
           select 1 from jsonb_each(case when jsonb_typeof(p_sides) = 'object' then p_sides else '{}'::jsonb end) s
            where not (s.key = any (case p_shape
                                      when 'round' then array['r']
                                      when 'long'  then array['a', 'b', 'y', 'z']
                                      when 'u'     then array['lo', 'to', 'ro', 'li', 'ti', 'ri']
                                      else array[]::text[] end))
               or s.value::text !~ '^[0-9]{1,2}$'
               or (s.key in ('y', 'z') and s.value::text not in ('0', '1')))
     and exists (
           select 1 from jsonb_each(case when jsonb_typeof(p_sides) = 'object' then p_sides else '{}'::jsonb end) s
            where s.value::text <> '0');
$$;

create table public.seat_tables (
  id            uuid primary key default gen_random_uuid(),
  wedding_id    uuid not null,
  event_id      uuid not null,
  label         text not null check (label <> '' and length(label) <= 40),
  shape         text not null check (shape in ('round', 'long', 'u')),
  sides         jsonb not null,
  -- Round: across. Long: its length. U: the top table's length. 0 is as small as its seats allow.
  length_cm     integer not null default 0 check (length_cm between 0 and 5000),
  -- U only: how long the two side tables are. 0 is as short as their seats allow.
  arm_cm        integer not null default 0 check (arm_cm between 0 and 5000),
  x_cm          integer not null check (x_cm between -100000 and 100000),
  y_cm          integer not null check (y_cm between -100000 and 100000),
  rotation_deg  integer not null default 0 check (rotation_deg between 0 and 359),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint seat_tables_sides_ok check (public.seat_sides_ok(shape, sides)),
  unique (id, event_id, wedding_id),
  foreign key (event_id, wedding_id) references public.events (id, wedding_id) on delete cascade
);
create index seat_tables_event_idx on public.seat_tables (wedding_id, event_id);
create trigger seat_tables_touch before update on public.seat_tables
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Who sits where: one row per seated guest; unseating deletes the row
-- ---------------------------------------------------------------------------
create table public.seat_guests (
  wedding_id  uuid not null,
  event_id    uuid not null,
  guest_id    uuid not null,
  table_id    uuid not null,
  side        text not null,
  seat        integer not null check (seat >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (event_id, guest_id),
  constraint seat_guests_seat_uq unique (table_id, side, seat) deferrable initially immediate,
  foreign key (guest_id, wedding_id) references public.guests (id, wedding_id) on delete cascade,
  foreign key (table_id, event_id, wedding_id) references public.seat_tables (id, event_id, wedding_id) on delete cascade
);
create index seat_guests_wedding_idx on public.seat_guests (wedding_id, event_id);
create trigger seat_guests_touch before update on public.seat_guests
  for each row execute function public.touch_updated_at();

-- A guest's seat is one the table has.
create function public.seat_guests_seat_check()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.seat >= coalesce((select (sides ->> new.side)::int from public.seat_tables where id = new.table_id), 0) then
    raise exception 'seat_no_such_seat' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger seat_guests_seat_check before insert or update of table_id, side, seat on public.seat_guests
  for each row execute function public.seat_guests_seat_check();

-- A table that loses seats unseats whoever was on them.
create function public.seat_tables_trim()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  delete from public.seat_guests g
   where g.table_id = new.id
     and g.seat >= coalesce((new.sides ->> g.side)::int, 0);
  return null;
end;
$$;
create trigger seat_tables_trim after update of sides on public.seat_tables
  for each row when (old.sides is distinct from new.sides) execute function public.seat_tables_trim();

-- ---------------------------------------------------------------------------
-- 3. One change to the plan, all or nothing
-- ---------------------------------------------------------------------------
-- p_change: { "deleteTables": [uuid], "tables": [{id, label, shape, sides, length, arm, x, y, rotation}],
--             "unseat": [guest uuid], "seat": [{guestId, tableId, side, seat}] }
-- Security invoker: RLS decides what the caller may touch.
create function public.seat_save(p_event_id uuid, p_change jsonb)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_wedding uuid;
begin
  select wedding_id into v_wedding from public.events where id = p_event_id;
  if v_wedding is null then
    raise exception 'seat_no_such_event' using errcode = 'P0002';
  end if;

  set constraints public.seat_guests_seat_uq deferred;

  delete from public.seat_tables
   where event_id = p_event_id
     and id in (select value::uuid from jsonb_array_elements_text(coalesce(p_change -> 'deleteTables', '[]')));

  insert into public.seat_tables (id, wedding_id, event_id, label, shape, sides, length_cm, arm_cm, x_cm, y_cm, rotation_deg)
  select t.id, v_wedding, p_event_id, t.label, t.shape, t.sides, t.length, t.arm, t.x, t.y, t.rotation
    from jsonb_to_recordset(coalesce(p_change -> 'tables', '[]'))
      as t (id uuid, label text, shape text, sides jsonb, length int, arm int, x int, y int, rotation int)
  on conflict (id) do update
     set label = excluded.label, shape = excluded.shape, sides = excluded.sides, length_cm = excluded.length_cm,
         arm_cm = excluded.arm_cm, x_cm = excluded.x_cm, y_cm = excluded.y_cm, rotation_deg = excluded.rotation_deg
   where seat_tables.event_id = p_event_id;

  delete from public.seat_guests
   where event_id = p_event_id
     and guest_id in (select value::uuid from jsonb_array_elements_text(coalesce(p_change -> 'unseat', '[]')));

  -- A deleted guest's seat shows as empty on screen, so free it for whoever is put there.
  delete from public.seat_guests s
   using jsonb_to_recordset(coalesce(p_change -> 'seat', '[]')) as n ("tableId" uuid, side text, seat int),
         public.guests g
   where s.event_id = p_event_id
     and s.table_id = n."tableId" and s.side = n.side and s.seat = n.seat
     and g.id = s.guest_id and g.deleted_at is not null;

  insert into public.seat_guests (wedding_id, event_id, guest_id, table_id, side, seat)
  select v_wedding, p_event_id, n."guestId", n."tableId", n.side, n.seat
    from jsonb_to_recordset(coalesce(p_change -> 'seat', '[]'))
      as n ("guestId" uuid, "tableId" uuid, side text, seat int)
  on conflict (event_id, guest_id) do update
     set table_id = excluded.table_id, side = excluded.side, seat = excluded.seat;

  -- Settle the seat clash here, so the caller gets it as this call's error.
  set constraints public.seat_guests_seat_uq immediate;
end;
$$;
revoke all on function public.seat_save(uuid, jsonb) from public, anon;
grant execute on function public.seat_save(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Tenancy, planner access, audit
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['seat_tables', 'seat_guests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_collaborator(wedding_id)) with check (public.is_collaborator(wedding_id))',
      t || '_collaborator', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('insert into public.planner_table_access (table_name, access, note) values (%L, %L, null)', t, 'write');
    execute format('create policy %I on public.%I for select to authenticated using (public.can_plan(wedding_id))', t || '_planner_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_plan(wedding_id))', t || '_planner_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_plan(wedding_id)) with check (public.can_plan(wedding_id))', t || '_planner_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_plan(wedding_id))', t || '_planner_delete', t);
  end loop;
end;
$$;

create trigger audit_row after insert or update or delete on public.seat_tables
  for each row execute function public.audit_row('id', '', 'label');
create trigger audit_row after insert or update or delete on public.seat_guests
  for each row execute function public.audit_row('event_id,guest_id', '', '');
