-- 0063_seating_stale_caller_hint.sql  (diagnostic only; no behaviour change)
--
-- Something calls seating_apply_items about once a second, every call is refused
-- as 'seating_stale' (SQLSTATE 40001), and nothing in the app's own code retries.
-- The Postgres log records the refusal but not who sent it. PostgREST hands every
-- function the request's headers (`request.headers`), so the refusal now carries
-- the caller's user agent, forwarded address and account id (the JWT's `sub` claim, read without the auth schema) as its error DETAIL,
-- which the Postgres log keeps.
--
-- Only those four fields are read. The headers also hold the caller's JWT and API
-- key; this migration never copies them. The error MESSAGE is unchanged
-- ('seating_stale'), so src/server/actions/seating-items.ts maps it as before.
--
-- seating_apply_items below is 0062's function, word for word, except the two
-- `raise exception 'seating_stale'` lines gain `detail = public.seating_caller_hint()`.
-- Take the detail out again in a later migration once the sender is found.

create or replace function public.seating_caller_hint()
returns text
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  h json;
  c json;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    h := null;
  end;
  begin
    c := nullif(current_setting('request.jwt.claims', true), '')::json;
  exception when others then
    c := null;
  end;
  return format(
    'user_agent=%s; x_forwarded_for=%s; x_real_ip=%s; user=%s',
    coalesce(left(h ->> 'user-agent', 200), '-'),
    coalesce(left(h ->> 'x-forwarded-for', 100), '-'),
    coalesce(left(h ->> 'x-real-ip', 100), '-'),
    coalesce(left(c ->> 'sub', 40), '-')
  );
end;
$$;
revoke all on function public.seating_caller_hint() from public, anon;
grant execute on function public.seating_caller_hint() to authenticated;

create or replace function public.seating_apply_items(
  p_event_id uuid,
  p_layout_id uuid,
  p_op text,
  p_items jsonb,
  p_space_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_layout public.seating_layouts%rowtype;
  v_wedding uuid;
  v_space uuid;
  v_item jsonb;
  v_kind text;
  v_id uuid;
  v_from jsonb;
  v_t public.seating_tables%rowtype;
  v_f public.seating_fixtures%rowtype;
  v_new uuid;
  v_label text;
  v_next int;
  v_sort int;
  v_rot int;
  v_z int;
  v_made_tables uuid[] := '{}';
  v_made_fixtures uuid[] := '{}';
  v_count int := 0;
  v_single boolean;
begin
  if p_op is null or p_op not in ('move', 'resize', 'copy', 'delete', 'stamp', 'lock', 'items', 'front', 'back') then
    raise exception 'unknown operation' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 500 then
    raise exception 'nothing to do' using errcode = '22023';
  end if;

  -- The layout on screen: this event's, not deleted, and not locked. (security invoker: a stranger sees no row.)
  select * into v_layout from public.seating_layouts y
   where y.id = p_layout_id and y.event_id = p_event_id and y.deleted_at is null;
  if not found then
    raise exception 'seating_layout_not_found' using errcode = 'P0002';
  end if;
  if v_layout.locked_at is not null then
    raise exception 'seating_room_locked' using errcode = 'P0001';
  end if;
  v_wedding := v_layout.wedding_id;

  perform pg_advisory_xact_lock(hashtext(p_event_id::text));

  if p_op in ('copy', 'stamp') then
    select s.id into v_space from public.seating_spaces s
     where s.id = coalesce(p_space_id, public.seating_first_space(p_layout_id)) and s.layout_id = p_layout_id;
    if v_space is null then
      raise exception 'seating_space_not_found' using errcode = 'P0002';
    end if;
    select coalesce(max(sort_order), 0) into v_sort from public.seating_tables where layout_id = p_layout_id;
    select coalesce(max((regexp_match(label, '^table\s+(\d+)$', 'i'))[1]::int), 0) into v_next
      from public.seating_tables where layout_id = p_layout_id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_kind := v_item->>'kind';
    if v_kind not in ('table', 'fixture') then
      raise exception 'nothing to do' using errcode = '22023';
    end if;

    -- New things -------------------------------------------------------------
    if p_op = 'stamp' then
      if v_kind = 'fixture' then
        insert into public.seating_fixtures
          (wedding_id, event_id, layout_id, space_id, kind, label, pos_x_cm, pos_y_cm, width_cm, depth_cm,
           custom_item_id, marquee_id)
        values (v_wedding, p_event_id, p_layout_id, v_space,
                (v_item->>'fixture_kind')::public.seating_fixture_kind, nullif(v_item->>'label', ''),
                round((v_item->>'x')::numeric)::int, round((v_item->>'y')::numeric)::int,
                (v_item->>'width')::int, (v_item->>'depth')::int,
                nullif(v_item->>'custom_item_id', '')::uuid, nullif(v_item->>'marquee_id', '')::uuid)
        returning id into v_new;
        v_made_fixtures := v_made_fixtures || v_new;
      else
        v_next := v_next + 1;
        v_sort := v_sort + 1;
        insert into public.seating_tables
          (wedding_id, event_id, layout_id, space_id, label, shape, capacity, reserved_seats, sort_order, pos_x_cm, pos_y_cm)
        values (v_wedding, p_event_id, p_layout_id, v_space, 'Table ' || v_next,
                (v_item->>'shape')::public.seating_table_shape, (v_item->>'capacity')::int,
                coalesce((v_item->>'reserved_seats')::int, 0), v_sort,
                round((v_item->>'x')::numeric)::int, round((v_item->>'y')::numeric)::int)
        returning id into v_new;
        v_made_tables := v_made_tables || v_new;
      end if;
      v_count := v_count + 1;
      continue;
    end if;

    -- Things that are already there ---------------------------------------------
    v_id := (v_item->>'id')::uuid;
    v_from := v_item->'from';
    v_rot := case when v_item ? 'rotation' and v_item->>'rotation' is not null
                  then ((round((v_item->>'rotation')::numeric)::int % 360) + 360) % 360 end;

    if v_kind = 'table' then
      select * into v_t from public.seating_tables
       where id = v_id and event_id = p_event_id and layout_id = p_layout_id for update;
      if not found then
        raise exception 'seating_item_missing' using errcode = 'P0002';
      end if;
      if v_t.locked and p_op in ('move', 'resize', 'delete') then
        raise exception 'seating_item_locked' using errcode = 'P0001';
      end if;
      if p_op in ('move', 'resize') and v_from is not null and jsonb_typeof(v_from) = 'object' then
        if v_t.pos_x_cm is distinct from (v_from->>'x')::int
           or v_t.pos_y_cm is distinct from (v_from->>'y')::int
           or v_t.rotation_deg is distinct from coalesce((v_from->>'rotation')::int, v_t.rotation_deg) then
          raise exception 'seating_stale' using errcode = '40001', detail = public.seating_caller_hint();
        end if;
      end if;

      if p_op = 'move' then
        update public.seating_tables
           set pos_x_cm = round((v_item->>'x')::numeric)::int, pos_y_cm = round((v_item->>'y')::numeric)::int,
               rotation_deg = coalesce(v_rot, rotation_deg)
         where id = v_id;
      elsif p_op = 'resize' then
        if v_t.shape::text not in ('round', 'square', 'long', 'head', 'sweetheart', 'oval') then
          raise exception 'seating_shape_not_resizable' using errcode = '22023';
        end if;
        v_single := v_t.shape::text in ('round', 'square');
        update public.seating_tables
           set pos_x_cm = round((v_item->>'x')::numeric)::int, pos_y_cm = round((v_item->>'y')::numeric)::int,
               length_cm = (v_item->>'width')::int,
               width_cm = case when v_single then (v_item->>'width')::int else (v_item->>'depth')::int end
         where id = v_id;
      elsif p_op = 'copy' then
        v_next := v_next + 1;
        v_sort := v_sort + 1;
        insert into public.seating_tables
        select (jsonb_populate_record(null::public.seating_tables,
                  to_jsonb(v_t) || jsonb_build_object(
                    'id', gen_random_uuid(), 'space_id', v_space, 'label', 'Table ' || v_next, 'sort_order', v_sort,
                    'pos_x_cm', round((v_item->>'x')::numeric)::int, 'pos_y_cm', round((v_item->>'y')::numeric)::int,
                    'rotation_deg', coalesce(v_rot, v_t.rotation_deg), 'locked', false, 'platter_counts', null,
                    'created_at', now(), 'updated_at', now()))).*
        returning id into v_new;
        v_made_tables := v_made_tables || v_new;
      elsif p_op = 'delete' then
        delete from public.seating_tables where id = v_id;   -- the guests go back to the tray (their seats cascade)
      elsif p_op = 'lock' then
        update public.seating_tables set locked = coalesce((v_item->>'locked')::boolean, true) where id = v_id;
      elsif p_op = 'items' then
        update public.seating_tables
           set table_items = coalesce(v_item->'table_items', '[]'::jsonb),
               style_changes = case when v_item ? 'style_changes' then nullif(v_item->'style_changes', 'null'::jsonb) else style_changes end
         where id = v_id;
      elsif p_op in ('front', 'back') then
        null; -- tables always draw above furniture and décor: nothing to order
      end if;
    else
      select * into v_f from public.seating_fixtures
       where id = v_id and event_id = p_event_id and layout_id = p_layout_id for update;
      if not found then
        raise exception 'seating_item_missing' using errcode = 'P0002';
      end if;
      if v_f.locked and p_op in ('move', 'resize', 'delete') then
        raise exception 'seating_item_locked' using errcode = 'P0001';
      end if;
      if p_op in ('move', 'resize') and v_from is not null and jsonb_typeof(v_from) = 'object' then
        if v_f.pos_x_cm is distinct from (v_from->>'x')::int
           or v_f.pos_y_cm is distinct from (v_from->>'y')::int
           or v_f.rotation_deg is distinct from coalesce((v_from->>'rotation')::int, v_f.rotation_deg)
           or v_f.width_cm is distinct from coalesce((v_from->>'width')::int, v_f.width_cm)
           or v_f.depth_cm is distinct from coalesce((v_from->>'depth')::int, v_f.depth_cm) then
          raise exception 'seating_stale' using errcode = '40001', detail = public.seating_caller_hint();
        end if;
      end if;

      if p_op = 'items' then
        raise exception 'only a table carries items' using errcode = '22023';
      end if;

      if p_op = 'move' then
        update public.seating_fixtures
           set pos_x_cm = round((v_item->>'x')::numeric)::int, pos_y_cm = round((v_item->>'y')::numeric)::int,
               rotation_deg = coalesce(v_rot, rotation_deg)
         where id = v_id;
      elsif p_op = 'resize' then
        update public.seating_fixtures
           set pos_x_cm = round((v_item->>'x')::numeric)::int, pos_y_cm = round((v_item->>'y')::numeric)::int,
               width_cm = (v_item->>'width')::int, depth_cm = (v_item->>'depth')::int
         where id = v_id;
      elsif p_op = 'copy' then
        insert into public.seating_fixtures
        select (jsonb_populate_record(null::public.seating_fixtures,
                  to_jsonb(v_f) || jsonb_build_object(
                    'id', gen_random_uuid(), 'space_id', v_space,
                    'pos_x_cm', round((v_item->>'x')::numeric)::int, 'pos_y_cm', round((v_item->>'y')::numeric)::int,
                    'rotation_deg', coalesce(v_rot, v_f.rotation_deg), 'locked', false,
                    'created_at', now(), 'updated_at', now()))).*
        returning id into v_new;
        v_made_fixtures := v_made_fixtures || v_new;
      elsif p_op = 'delete' then
        delete from public.seating_fixtures where id = v_id;
      elsif p_op = 'lock' then
        update public.seating_fixtures set locked = coalesce((v_item->>'locked')::boolean, true) where id = v_id;
      elsif p_op = 'front' then
        select coalesce(max(z), 0) + 1 into v_z from public.seating_fixtures where space_id = v_f.space_id;
        update public.seating_fixtures set z = v_z where id = v_id;
      elsif p_op = 'back' then
        select coalesce(min(z), 0) - 1 into v_z from public.seating_fixtures where space_id = v_f.space_id;
        update public.seating_fixtures set z = v_z where id = v_id;
      end if;
    end if;
    v_count := v_count + 1;
  end loop;

  return jsonb_build_object('count', v_count, 'tables', to_jsonb(v_made_tables), 'fixtures', to_jsonb(v_made_fixtures));
end;
$$;

revoke all on function public.seating_apply_items(uuid, uuid, text, jsonb, uuid) from public, anon;
grant execute on function public.seating_apply_items(uuid, uuid, text, jsonb, uuid) to authenticated;
