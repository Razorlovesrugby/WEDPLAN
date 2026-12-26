-- 0066_seating.sql  (spec 75: seating, from scratch)
--
-- The new seating plan: a room per event, its tables, and who sits on which
-- chair. Three tables and one function, nothing else. Built after 0065 removed
-- the old seating; nothing here reads or replaces an old table.
--
-- No polling, no stale-position check: last write wins. The one real clash, two
-- guests on one chair, is the unique (table_id, chair) index. It is deferrable
-- so seat_swap() can pass through a moment with both guests on one chair.
--
-- Can be applied before or after 0065: it touches nothing of the old seating.

-- ---------------------------------------------------------------------------
-- 1. The room: one per event
-- ---------------------------------------------------------------------------
create table public.seat_rooms (
  wedding_id  uuid not null,
  event_id    uuid primary key,
  width_cm    integer not null default 2000 check (width_cm between 300 and 20000),
  depth_cm    integer not null default 1500 check (depth_cm between 300 and 20000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (event_id, wedding_id) references public.events (id, wedding_id) on delete cascade
);
create index seat_rooms_wedding_idx on public.seat_rooms (wedding_id);
create trigger seat_rooms_touch before update on public.seat_rooms
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table public.seat_tables (
  id            uuid primary key default gen_random_uuid(),
  wedding_id    uuid not null,
  event_id      uuid not null,
  label         text not null check (label <> '' and length(label) <= 40),
  shape         text not null default 'round' check (shape in ('round', 'rect', 'long')),
  chairs        integer not null check (chairs between 1 and 30),
  x_cm          integer not null check (x_cm between 0 and 20000),
  y_cm          integer not null check (y_cm between 0 and 20000),
  rotation_deg  integer not null default 0 check (rotation_deg between 0 and 359),
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, wedding_id),
  unique (id, event_id, wedding_id),
  foreign key (event_id, wedding_id) references public.events (id, wedding_id) on delete cascade
);
create index seat_tables_event_idx on public.seat_tables (wedding_id, event_id, sort_order);
create trigger seat_tables_touch before update on public.seat_tables
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Who sits where: one row per seated guest; unseating deletes the row
-- ---------------------------------------------------------------------------
create table public.seat_guests (
  wedding_id  uuid not null,
  event_id    uuid not null,
  guest_id    uuid not null,
  table_id    uuid not null,
  chair       integer not null check (chair between 0 and 29),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (event_id, guest_id),
  constraint seat_guests_chair_uq unique (table_id, chair) deferrable initially immediate,
  foreign key (guest_id, wedding_id) references public.guests (id, wedding_id) on delete cascade,
  foreign key (table_id, event_id, wedding_id) references public.seat_tables (id, event_id, wedding_id) on delete cascade
);
create index seat_guests_wedding_idx on public.seat_guests (wedding_id, event_id);
create trigger seat_guests_touch before update on public.seat_guests
  for each row execute function public.touch_updated_at();

-- A guest's chair is one the table has.
create or replace function public.seat_guests_chair_check()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.chair >= (select chairs from public.seat_tables where id = new.table_id) then
    raise exception 'seat_no_such_chair' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger seat_guests_chair_check before insert or update of chair, table_id on public.seat_guests
  for each row execute function public.seat_guests_chair_check();

-- A table can't lose a chair someone is sitting on.
create or replace function public.seat_tables_chairs_check()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.chairs < old.chairs
     and exists (select 1 from public.seat_guests where table_id = new.id and chair >= new.chairs) then
    raise exception 'seat_chair_taken' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger seat_tables_chairs_check before update of chairs on public.seat_tables
  for each row execute function public.seat_tables_chairs_check();

-- ---------------------------------------------------------------------------
-- 4. Swap two seated guests, in one transaction
-- ---------------------------------------------------------------------------
create or replace function public.seat_swap(p_event_id uuid, p_a uuid, p_b uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  a public.seat_guests%rowtype;
  b public.seat_guests%rowtype;
begin
  select * into a from public.seat_guests where event_id = p_event_id and guest_id = p_a for update;
  select * into b from public.seat_guests where event_id = p_event_id and guest_id = p_b for update;
  if a.guest_id is null or b.guest_id is null or p_a = p_b then
    raise exception 'seat_not_seated' using errcode = 'P0002';
  end if;
  set constraints public.seat_guests_chair_uq deferred;
  update public.seat_guests set table_id = b.table_id, chair = b.chair where event_id = p_event_id and guest_id = p_a;
  update public.seat_guests set table_id = a.table_id, chair = a.chair where event_id = p_event_id and guest_id = p_b;
end;
$$;
revoke all on function public.seat_swap(uuid, uuid, uuid) from public, anon;
grant execute on function public.seat_swap(uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Tenancy, planner access, audit
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['seat_rooms', 'seat_tables', 'seat_guests'] loop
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

create trigger audit_row after insert or update or delete on public.seat_rooms
  for each row execute function public.audit_row('event_id', '', '');
create trigger audit_row after insert or update or delete on public.seat_tables
  for each row execute function public.audit_row('id', '', 'label');
create trigger audit_row after insert or update or delete on public.seat_guests
  for each row execute function public.audit_row('event_id,guest_id', '', '');
