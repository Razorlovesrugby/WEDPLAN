-- ===========================================================================
-- The seating plan, from scratch (spec 75, migration 0066)
-- ===========================================================================
-- Asserted: tenancy (a stranger and anon see and write nothing); one chair per
-- guest per event and one guest per chair; a chair the table doesn't have is
-- refused; a table can't lose a chair someone sits on; the app's upsert on
-- (event_id, guest_id) moves a guest without losing anyone (CLAUDE.md: test
-- every new onConflict); seat_swap() swaps, even across tables; deleting a
-- table unseats its guests; the audit trigger fires.
-- ===========================================================================
\set ON_ERROR_STOP on
\o /dev/null

\set w1        '''11111111-1111-4111-8111-111111111111'''
\set alex      '''aaaaaaaa-0000-4000-8000-000000000001'''
\set stranger  '''cccccccc-0000-4000-8000-000000000003'''
\set reception '''e2222222-2222-4222-8222-222222222222'''
\set chidi     '''9a000000-0000-4000-8000-000000000001'''
\set ngozi     '''9a000000-0000-4000-8000-000000000002'''
\set priya     '''9a000000-0000-4000-8000-000000000005'''
\set t1        '''5ea70000-0000-4000-8000-000000000001'''
\set t2        '''5ea70000-0000-4000-8000-000000000002'''

create or replace function pg_temp.expect(actual bigint, wanted bigint, label text)
returns void language plpgsql as $$
begin
  if actual is distinct from wanted then
    raise exception 'FAIL % — expected %, got %', label, wanted, actual;
  end if;
  raise notice '  ok  %', label;
end;
$$;

create or replace function pg_temp.expect_true(actual boolean, label text)
returns void language plpgsql as $$
begin
  if actual is not true then
    raise exception 'FAIL % — expected true', label;
  end if;
  raise notice '  ok  %', label;
end;
$$;

-- The error's SQLSTATE and, when given, its message must both match.
create or replace function pg_temp.expect_error(stmt text, code text, label text, msg text default null)
returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL % — expected error %, none raised', label, code;
exception when others then
  if sqlstate = code and (msg is null or sqlerrm = msg) then
    raise notice '  ok  %', label;
  elsif sqlstate = 'P0001' and sqlerrm like 'FAIL %' then
    raise;
  else
    raise exception 'FAIL % — expected % %, got % (%)', label, code, coalesce(msg, ''), sqlstate, sqlerrm;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. A room, two tables, guests seated; the rules on chairs
-- ---------------------------------------------------------------------------
begin;
select set_config('request.jwt.claim.sub', :alex, true);
set local role authenticated;

insert into public.seat_rooms (wedding_id, event_id) values (:w1, :reception);
select pg_temp.expect((select width_cm from public.seat_rooms where event_id = :reception), 2000, 'a new room is 20 m wide');
-- How setRoomSize saves: an upsert on event_id.
insert into public.seat_rooms (wedding_id, event_id, width_cm, depth_cm) values (:w1, :reception, 3000, 1200)
on conflict (event_id) do update set width_cm = excluded.width_cm, depth_cm = excluded.depth_cm;
select pg_temp.expect((select width_cm + depth_cm from public.seat_rooms where event_id = :reception), 4200, 'saving the room size again updates the one room');
insert into public.seat_tables (id, wedding_id, event_id, label, shape, chairs, x_cm, y_cm)
values (:t1, :w1, :reception, 'Table 1', 'round', 4, 500, 500),
       (:t2, :w1, :reception, 'Table 2', 'long', 6, 900, 500);

-- How src/server/actions/seating.ts seats guests: an upsert on (event_id, guest_id).
insert into public.seat_guests (wedding_id, event_id, guest_id, table_id, chair)
values (:w1, :reception, :chidi, :t1, 0), (:w1, :reception, :ngozi, :t1, 1)
on conflict (event_id, guest_id) do update set table_id = excluded.table_id, chair = excluded.chair;
select pg_temp.expect((select count(*) from public.seat_guests where table_id = :t1), 2, 'two guests seated in one upsert');

insert into public.seat_guests (wedding_id, event_id, guest_id, table_id, chair)
values (:w1, :reception, :chidi, :t2, 3)
on conflict (event_id, guest_id) do update set table_id = excluded.table_id, chair = excluded.chair;
select pg_temp.expect((select chair from public.seat_guests where guest_id = :chidi and event_id = :reception), 3, 'seating a seated guest moves them');
select pg_temp.expect((select count(*) from public.seat_guests where event_id = :reception), 2, '… and nobody is lost or doubled');

select pg_temp.expect_error(format(
  'insert into public.seat_guests (wedding_id, event_id, guest_id, table_id, chair) values (%L, %L, %L, %L, 1)',
  :w1, :reception, :priya, :t1), '23505', 'a taken chair refuses a second guest');
select pg_temp.expect_error(format(
  'insert into public.seat_guests (wedding_id, event_id, guest_id, table_id, chair) values (%L, %L, %L, %L, 4)',
  :w1, :reception, :priya, :t1), '23514', 'a chair the table doesn''t have is refused', 'seat_no_such_chair');
select pg_temp.expect_error(format('update public.seat_tables set chairs = 3 where id = %L', :t2),
  '23514', 'a table can''t lose a chair someone sits on', 'seat_chair_taken');
update public.seat_tables set chairs = 2 where id = :t1;
select pg_temp.expect((select chairs from public.seat_tables where id = :t1), 2, '… but can lose empty ones');
select pg_temp.expect_error(format(
  'insert into public.seat_tables (wedding_id, event_id, label, chairs, x_cm, y_cm) values (%L, %L, ''Big'', 31, 0, 0)',
  :w1, :reception), '23514', 'thirty chairs is the most');
select pg_temp.expect_error(format(
  'insert into public.seat_tables (wedding_id, event_id, label, shape, chairs, x_cm, y_cm) values (%L, %L, ''Odd'', ''square'', 4, 0, 0)',
  :w1, :reception), '23514', 'only round, rect and long');

-- ---------------------------------------------------------------------------
-- 2. Swap
-- ---------------------------------------------------------------------------
select public.seat_swap(:reception, :chidi, :ngozi);
select pg_temp.expect_true((select table_id = :t1 and chair = 1 from public.seat_guests where guest_id = :chidi and event_id = :reception), 'a swap moves the first guest to the second''s chair');
select pg_temp.expect_true((select table_id = :t2 and chair = 3 from public.seat_guests where guest_id = :ngozi and event_id = :reception), '… and the second to the first''s, across tables');
select pg_temp.expect_error(format('select public.seat_swap(%L, %L, %L)', :reception, :chidi, :priya),
  'P0002', 'a swap with an unseated guest is refused', 'seat_not_seated');

-- ---------------------------------------------------------------------------
-- 3. Deleting a table unseats its guests; the audit trigger fires
-- ---------------------------------------------------------------------------
delete from public.seat_tables where id = :t2;
select pg_temp.expect((select count(*) from public.seat_guests where guest_id = :ngozi), 0, 'deleting a table unseats its guests');
select pg_temp.expect((select count(*) from public.guests where id = :ngozi), 1, '… and never touches the guest');
select pg_temp.expect_true((select count(*) > 0 from public.audit_log where wedding_id = :w1 and table_name = 'seat_guests'), 'seating changes are audited');
rollback;

-- ---------------------------------------------------------------------------
-- 4. Tenancy
-- ---------------------------------------------------------------------------
begin;
select set_config('request.jwt.claim.sub', :alex, true);
set local role authenticated;
insert into public.seat_tables (id, wedding_id, event_id, label, chairs, x_cm, y_cm) values (:t1, :w1, :reception, 'Table 1', 4, 500, 500);
insert into public.seat_guests (wedding_id, event_id, guest_id, table_id, chair) values (:w1, :reception, :chidi, :t1, 0);

select set_config('request.jwt.claim.sub', :stranger, true);
select pg_temp.expect((select count(*) from public.seat_tables), 0, 'a stranger sees no tables');
select pg_temp.expect((select count(*) from public.seat_guests), 0, '… and nobody seated');
select pg_temp.expect_error(format(
  'insert into public.seat_tables (wedding_id, event_id, label, chairs, x_cm, y_cm) values (%L, %L, ''Mine'', 4, 0, 0)',
  :w1, :reception), '42501', 'a stranger can''t add a table to another wedding');
select pg_temp.expect_error(format('select public.seat_swap(%L, %L, %L)', :reception, :chidi, :chidi),
  'P0002', 'a stranger''s swap finds nobody seated');
rollback;

begin;
set local role anon;
select pg_temp.expect_error('select count(*) from public.seat_guests', '42501', 'anon can''t read who sits where');
select pg_temp.expect_error(format('select public.seat_swap(%L, %L, %L)', :reception, :chidi, :ngozi), '42501', 'anon can''t swap');
rollback;
