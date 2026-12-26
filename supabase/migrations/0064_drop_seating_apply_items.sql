-- 0064_drop_seating_apply_items.sql  (spec 74 step 1)
--
-- Drops seating_apply_items() and its diagnostic helper seating_caller_hint().
--
-- Something outside the app called seating_apply_items about once a second, every
-- call refused as 'seating_stale', from at least 18 Dec until the planner dropped
-- the function by hand in the live SQL editor on 2026-12-26 01:34 UTC; the calls
-- stopped at that moment. This file records that drop so a fresh database matches
-- live. `if exists` because live already has it.
--
-- After this the Room view's drag, turn, resize, copy, delete, stamp, lock and
-- reorder answer "function not found". The planner doesn't use them, and spec 74
-- removes that code and the rest of seating.

drop function if exists public.seating_apply_items(uuid, uuid, text, jsonb, uuid);
drop function if exists public.seating_caller_hint();
