-- ===========================================================================
-- The seating canvas, round two (spec 59 Parts D and E, spec 60 Part A and E.2,
-- migration 0062)
-- ===========================================================================
-- Asserted: the new columns and their bounds; seating_state() carries them and
-- restore_seating_state() puts them back (and fills the defaults for a state
-- taken before they existed); and trying a layout copies them.
-- seating_apply_items() and its tests were removed by migration 0064 (spec 74);
-- the end of this file checks the function is gone.
-- ===========================================================================
\set ON_ERROR_STOP on
\o /dev/null

\set w1        '''11111111-1111-4111-8111-111111111111'''
\set alex      '''aaaaaaaa-0000-4000-8000-000000000001'''
\set stranger  '''cccccccc-0000-4000-8000-000000000003'''
\set ceremony  '''e1111111-1111-4111-8111-111111111111'''
\set reception '''e2222222-2222-4222-8222-222222222222'''
\set chidi     '''9a000000-0000-4000-8000-000000000001'''
\set t1        '''5ea70000-0000-4000-8000-000000000001'''
\set t2        '''5ea70000-0000-4000-8000-000000000002'''
\set t3        '''5ea70000-0000-4000-8000-000000000003'''
\set f1        '''5ea70000-0000-4000-8000-0000000000f1'''
\set f2        '''5ea70000-0000-4000-8000-0000000000f2'''
\set gone      '''5ea70000-0000-4000-8000-0000000000ff'''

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
-- 1. The columns and their bounds
-- ---------------------------------------------------------------------------
begin;
select set_config('request.jwt.claim.sub', :alex, true);
set local role authenticated;

insert into public.seating_tables (id, wedding_id, event_id, label, shape, capacity, sort_order, pos_x_cm, pos_y_cm)
values (:t1, :w1, :reception, 'Table 1', 'round', 8, 1, 500, 500);
insert into public.seating_fixtures (id, wedding_id, event_id, kind, pos_x_cm, pos_y_cm, width_cm, depth_cm)
values (:f1, :w1, :reception, 'dance_floor', 1000, 700, 500, 500);
insert into public.seating_table_styles (wedding_id, name) values (:w1, 'Long, family style');

select pg_temp.expect_true((select table_items = '[]'::jsonb and not locked from public.seating_tables where id = :t1),
  'a table starts with no items and unlocked');
select pg_temp.expect_true((select not locked and z = 0 from public.seating_fixtures where id = :f1), 'a fixture starts unlocked at z = 0');
select pg_temp.expect_true((select item_rules = '[]'::jsonb from public.seating_table_styles where name = 'Long, family style'),
  'a style starts with no rules');

select pg_temp.expect_error(format('update public.seating_tables set table_items = ''{}'' where id = %L', :t1), '23514',
  'table items must be an array');
select pg_temp.expect_error(format('update public.seating_tables set table_items = (select jsonb_agg(i) from generate_series(1, 201) i) where id = %L', :t1), '23514',
  'a table carries 200 items at most');
select pg_temp.expect_error('update public.seating_table_styles set item_rules = ''{}''', '23514', 'rules must be an array');
select pg_temp.expect_error('update public.seating_table_styles set item_rules = (select jsonb_agg(i) from generate_series(1, 41) i)', '23514',
  'a style holds 40 rules at most');
rollback;

-- ---------------------------------------------------------------------------
-- 2. State carries the columns; restore puts them back
-- ---------------------------------------------------------------------------
begin;
select set_config('request.jwt.claim.sub', :alex, true);
set local role authenticated;
insert into public.seating_tables (id, wedding_id, event_id, label, shape, capacity, sort_order, pos_x_cm, pos_y_cm, table_items, locked)
values (:t1, :w1, :reception, 'Table 1', 'round', 8, 1, 500, 500, '[{"id":"i1","kind":"candles","along":0.25,"across":0.1}]', true);
insert into public.seating_fixtures (id, wedding_id, event_id, kind, pos_x_cm, pos_y_cm, width_cm, depth_cm, locked, z)
values (:f1, :w1, :reception, 'dance_floor', 1000, 700, 500, 500, true, 5);
create temp table ids as select (select id from public.seating_layouts where event_id = :reception and is_live) as live;
create temp table st as select public.seating_state(:reception, (select live from ids)) as s;

select pg_temp.expect_true((select s->'tables'->0->'table_items'->0->>'kind' = 'candles' and (s->'tables'->0->>'locked')::boolean from st),
  'the state carries a table''s items and lock');
select pg_temp.expect_true((select (s->'fixtures'->0->>'locked')::boolean and (s->'fixtures'->0->>'z')::int = 5 from st),
  'the state carries a fixture''s lock and order');

delete from public.seating_tables where id = :t1;
delete from public.seating_fixtures where id = :f1;
select public.restore_seating_state(:reception, (select s from st), null, (select live from ids));
select pg_temp.expect_true((select table_items->0->>'id' = 'i1' and locked from public.seating_tables where id = :t1),
  'restore puts a table''s items and lock back');
select pg_temp.expect_true((select locked and z = 5 from public.seating_fixtures where id = :f1), 'restore puts a fixture''s lock and order back');
select pg_temp.expect_true((select public.seating_state(:reception, (select live from ids)) = (select s from st) from ids), 'the round trip is exact');

-- A state taken before the columns existed has none of them: they take their defaults.
create temp table old as
  select jsonb_set(jsonb_set(s, '{tables}', (select jsonb_agg(t - 'table_items' - 'locked') from jsonb_array_elements(s->'tables') t)),
                   '{fixtures}', (select jsonb_agg(f - 'locked' - 'z') from jsonb_array_elements(s->'fixtures') f)) as s from st;
select public.restore_seating_state(:reception, (select s from old), null, (select live from ids));
select pg_temp.expect_true((select table_items = '[]'::jsonb and not locked from public.seating_tables where id = :t1),
  'an older state restores with no items and unlocked');
select pg_temp.expect_true((select not locked and z = 0 from public.seating_fixtures where id = :f1), '… and fixtures unlocked at z = 0');

-- Trying a layout copies them.
update public.seating_tables set table_items = '[{"id":"i1","kind":"candles","along":0.25,"across":0.1}]', locked = true where id = :t1;
update public.seating_fixtures set z = 7 where id = :f1;
create temp table draft as select public.seating_try_layout(:reception, (select live from ids), 'With items') as id;
select pg_temp.expect_true((select jsonb_array_length(table_items) = 1 and locked from public.seating_tables where layout_id = (select id from draft)),
  'a draft copies a table''s items and lock');
select pg_temp.expect((select z from public.seating_fixtures where layout_id = (select id from draft)), 7, '… and a fixture''s order');
rollback;

-- ---------------------------------------------------------------------------
-- 3. seating_apply_items is gone (migration 0064, spec 74 step 1)
-- ---------------------------------------------------------------------------
select pg_temp.expect_true(to_regprocedure('public.seating_apply_items(uuid,uuid,text,jsonb,uuid)') is null, 'seating_apply_items() is dropped');
select pg_temp.expect_true(to_regprocedure('public.seating_caller_hint()') is null, 'seating_caller_hint() is dropped');
