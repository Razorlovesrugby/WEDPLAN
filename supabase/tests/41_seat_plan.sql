-- ===========================================================================
-- The seating plan (spec 75, migration 0066)
-- ===========================================================================
-- Asserted, through seat_save() as the app calls it: tables are added, changed
-- and deleted; guests are seated, moved, swapped and unseated without losing
-- anyone (CLAUDE.md: test every new onConflict); a taken seat and a seat the
-- table doesn't have are refused, and a refused change leaves nothing behind;
-- losing seats or a table unseats its guests; a deleted guest's seat is free;
-- a planner may save; a stranger and anon may not; changes are audited.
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

-- A change with one guest on one seat.
create or replace function pg_temp.sit(guest uuid, tbl uuid, side text, seat int) returns jsonb language sql as $$
  select jsonb_build_object('seat', jsonb_build_array(jsonb_build_object('guestId', guest, 'tableId', tbl, 'side', side, 'seat', seat)));
$$;
create or replace function pg_temp.tbl(id uuid, label text, shape text, sides jsonb) returns jsonb language sql as $$
  select jsonb_build_object('tables', jsonb_build_array(jsonb_build_object(
    'id', id, 'label', label, 'shape', shape, 'sides', sides, 'length', 0, 'arm', 0, 'x', -50, 'y', 100, 'rotation', 45)));
$$;
create or replace function pg_temp.at(guest uuid) returns text language sql as $$
  select t.label || ' ' || g.side || g.seat from public.seat_guests g join public.seat_tables t on t.id = g.table_id where g.guest_id = guest;
$$;

-- ---------------------------------------------------------------------------
-- 1. Tables and seats
-- ---------------------------------------------------------------------------
begin;
select set_config('request.jwt.claim.sub', :alex, true);
set local role authenticated;

select public.seat_save(:reception, pg_temp.tbl(:t1, 'One', 'round', '{"r": 4}'));
select public.seat_save(:reception, pg_temp.tbl(:t2, 'U', 'u', '{"lo": 3, "to": 4, "ro": 3, "li": 2, "ti": 0, "ri": 0}'));
select pg_temp.expect((select count(*) from public.seat_tables where event_id = :reception and wedding_id = :w1), 2, 'two tables saved');
select public.seat_save(:reception, pg_temp.tbl(:t1, 'First', 'round', '{"r": 4}'));
select pg_temp.expect_true((select label = 'First' and x_cm = -50 and rotation_deg = 45 from public.seat_tables where id = :t1), 'saving a table again changes it');
select pg_temp.expect((select count(*) from public.seat_tables where event_id = :reception), 2, '… and adds no second one');

select public.seat_save(:reception, pg_temp.sit(:chidi, :t1, 'r', 0));
select public.seat_save(:reception, pg_temp.sit(:ngozi, :t2, 'li', 1));
select pg_temp.expect_true(pg_temp.at(:ngozi) = 'U li1', 'a guest sits inside a U');
select public.seat_save(:reception, pg_temp.sit(:chidi, :t2, 'to', 3));
select pg_temp.expect_true(pg_temp.at(:chidi) = 'U to3', 'seating a seated guest moves them');
select pg_temp.expect((select count(*) from public.seat_guests where event_id = :reception), 2, '… and nobody is lost or doubled');

-- Swap: both rows in one change.
select public.seat_save(:reception, jsonb_build_object('seat', (pg_temp.sit(:chidi, :t2, 'li', 1) -> 'seat') || (pg_temp.sit(:ngozi, :t2, 'to', 3) -> 'seat')));
select pg_temp.expect_true(pg_temp.at(:chidi) = 'U li1' and pg_temp.at(:ngozi) = 'U to3', 'two guests swap seats');

select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception, pg_temp.sit(:priya, :t2, 'to', 3)), '23505', 'a taken seat refuses a second guest');
select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception, pg_temp.sit(:priya, :t1, 'r', 4)), '23514', 'a seat the table doesn''t have is refused', 'seat_no_such_seat');
select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception, pg_temp.sit(:priya, :t2, 'ti', 0)), '23514', 'a side with no seats is refused', 'seat_no_such_seat');
select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception,
  pg_temp.sit(:priya, :t2, 'to', 3) || pg_temp.tbl(:t1, 'Half done', 'round', '{"r": 4}')), '23505', 'a change with one bad part is refused');
select pg_temp.expect_true((select label = 'First' from public.seat_tables where id = :t1), '… and none of it is kept');

select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception, pg_temp.tbl(:t1, 'X', 'round', '{"a": 4}')), '23514', 'a round table has no side a');
select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception, pg_temp.tbl(:t1, 'X', 'u', '{"lo": -1}')), '23514', 'seats can''t be negative');
select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception, pg_temp.tbl(:t1, 'X', 'long', '{"a": 0, "b": 0}')), '23514', 'a table needs at least one seat');
select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception, pg_temp.tbl(:t1, 'X', 'square', '{"r": 4}')), '23514', 'only round, long and u');

-- ---------------------------------------------------------------------------
-- 2. Losing seats, unseating, deleting
-- ---------------------------------------------------------------------------
select public.seat_save(:reception, pg_temp.tbl(:t2, 'U', 'u', '{"lo": 3, "to": 4, "ro": 3, "li": 0, "ti": 0, "ri": 0}'));
select pg_temp.expect((select count(*) from public.seat_guests where guest_id = :chidi), 0, 'clearing the inside unseats who sat there');
select pg_temp.expect_true(pg_temp.at(:ngozi) = 'U to3', '… and leaves the outside alone');
select public.seat_save(:reception, jsonb_build_object('unseat', jsonb_build_array(:ngozi)) || pg_temp.sit(:chidi, :t2, 'to', 3));
select pg_temp.expect_true(pg_temp.at(:ngozi) is null and pg_temp.at(:chidi) = 'U to3', 'one guest takes another''s seat in one change');

select public.seat_save(:reception, jsonb_build_object('deleteTables', jsonb_build_array(:t2)));
select pg_temp.expect((select count(*) from public.seat_guests where guest_id = :chidi), 0, 'deleting a table unseats its guests');
select pg_temp.expect((select count(*) from public.guests where id = :chidi), 1, '… and never touches the guest');
-- Undoing that delete: the table and its guest come back in one change.
select public.seat_save(:reception, pg_temp.tbl(:t2, 'U', 'u', '{"to": 4}') || pg_temp.sit(:chidi, :t2, 'to', 3));
select pg_temp.expect_true(pg_temp.at(:chidi) = 'U to3', 'undoing a delete brings back the table and its guest');

update public.guests set deleted_at = now() where id = :chidi;
select public.seat_save(:reception, pg_temp.sit(:priya, :t2, 'to', 3));
select pg_temp.expect_true(pg_temp.at(:priya) = 'U to3', 'a deleted guest''s seat can be taken');
select pg_temp.expect_true((select count(*) > 0 from public.audit_log where wedding_id = :w1 and table_name = 'seat_guests'), 'seating changes are audited');
rollback;

-- ---------------------------------------------------------------------------
-- 3. Tenancy
-- ---------------------------------------------------------------------------
begin;
insert into public.people (wedding_id, name, user_id, access) values (:w1, 'Pat', :stranger, 'planner');
select set_config('request.jwt.claim.sub', :stranger, true);
set local role authenticated;
select public.seat_save(:reception, pg_temp.tbl(:t1, 'One', 'round', '{"r": 4}') || pg_temp.sit(:chidi, :t1, 'r', 0));
select pg_temp.expect((select count(*) from public.seat_guests), 1, 'the wedding''s planner can seat guests');
rollback;

begin;
select set_config('request.jwt.claim.sub', :alex, true);
set local role authenticated;
select public.seat_save(:reception, pg_temp.tbl(:t1, 'One', 'round', '{"r": 4}') || pg_temp.sit(:chidi, :t1, 'r', 0));
select set_config('request.jwt.claim.sub', :stranger, true);
select pg_temp.expect((select count(*) from public.seat_tables), 0, 'a stranger sees no tables');
select pg_temp.expect((select count(*) from public.seat_guests), 0, '… and nobody seated');
select pg_temp.expect_error(format('select public.seat_save(%L, %L)', :reception, pg_temp.sit(:chidi, :t1, 'r', 1)), 'P0002', 'a stranger can''t save to another wedding''s event', 'seat_no_such_event');
select pg_temp.expect_error(format('insert into public.seat_tables (wedding_id, event_id, label, shape, sides, x_cm, y_cm) values (%L, %L, ''Mine'', ''round'', ''{"r": 4}'', 0, 0)', :w1, :reception), '42501', '… nor add a table directly');
rollback;

begin;
set local role anon;
select pg_temp.expect_error('select count(*) from public.seat_guests', '42501', 'anon can''t read who sits where');
select pg_temp.expect_error(format('select public.seat_save(%L, ''{}'')', :reception), '42501', 'anon can''t save');
rollback;
