"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MAX_CHAIRS } from "@/lib/seating/plan";
import { getSeatPlan, type SeatPlan } from "@/server/queries/seating";
import { requireWedding } from "@/server/queries/wedding";
import { fail, ok, type ActionResult } from "./result";

/**
 * The seating plan's writes (spec 75). Each is one call from the screen, which
 * has already shown the change; on failure it puts things back. Nothing here
 * retries, and nothing calls revalidatePath: the screen keeps its own state, and
 * a revalidation would send the whole page back with every write.
 */

const uuid = z.string().uuid();
const CHAIR_TAKEN = "That chair was just taken.";

/** What a database refusal means to the person tapping. */
function explain(error: { code?: string; message: string }): string {
  if (error.code === "23505") return CHAIR_TAKEN;
  if (error.message.includes("seat_no_such_chair")) return "That table doesn't have that chair.";
  if (error.message.includes("seat_chair_taken")) return "Someone sits on a chair you're taking away. Move them first.";
  if (error.message.includes("seat_not_seated")) return "Both guests need to be seated to swap.";
  if (error.code === "23503") return "That table or guest is no longer there.";
  return error.message;
}

const moveSchema = z.object({ guestId: uuid, tableId: uuid.nullable(), chair: z.number().int().min(0).max(MAX_CHAIRS - 1).nullable() });

/** Seats, moves and unseats guests in one go. A move with `tableId: null` unseats. */
export async function placeGuests(eventId: string, moves: unknown): Promise<ActionResult> {
  const parsed = z.array(moveSchema).min(1).max(500).safeParse(moves);
  if (!uuid.safeParse(eventId).success || !parsed.success) return fail("That isn't a seating change");
  const wedding = await requireWedding();
  const supabase = await createClient();

  const unseat = parsed.data.filter((m) => m.tableId === null).map((m) => m.guestId);
  const seat = parsed.data.flatMap((m) => (m.tableId !== null && m.chair !== null ? [{ guestId: m.guestId, tableId: m.tableId, chair: m.chair }] : []));

  if (seat.length > 0) {
    // A soft-deleted guest's chair reads as empty on screen; free it here so it can be taken.
    const atTables = await supabase
      .from("seat_guests")
      .select("guest_id, table_id, chair")
      .eq("event_id", eventId)
      .in("table_id", [...new Set(seat.map((s) => s.tableId))]);
    if (atTables.error) return fail(explain(atTables.error));
    const onTargets = (atTables.data ?? []).filter((r) => seat.some((s) => s.tableId === r.table_id && s.chair === r.chair)).map((r) => r.guest_id);
    if (onTargets.length > 0) {
      const gone = await supabase.from("guests").select("id").in("id", onTargets).not("deleted_at", "is", null);
      if (gone.error) return fail(explain(gone.error));
      unseat.push(...(gone.data ?? []).map((g) => g.id));
    }
  }

  if (unseat.length > 0) {
    const { error } = await supabase.from("seat_guests").delete().eq("event_id", eventId).in("guest_id", unseat);
    if (error) return fail(explain(error));
  }
  if (seat.length > 0) {
    const { error } = await supabase
      .from("seat_guests")
      .upsert(
        seat.map((s) => ({ wedding_id: wedding.id, event_id: eventId, guest_id: s.guestId, table_id: s.tableId, chair: s.chair })),
        { onConflict: "event_id,guest_id" },
      );
    if (error) return fail(explain(error));
  }
  return ok(undefined);
}

/** Two seated guests change chairs. */
export async function swapGuests(eventId: string, a: string, b: string): Promise<ActionResult> {
  if (![eventId, a, b].every((id) => uuid.safeParse(id).success)) return fail("That isn't a swap");
  await requireWedding();
  const supabase = await createClient();
  const { error } = await supabase.rpc("seat_swap", { p_event_id: eventId, p_a: a, p_b: b });
  if (error) return fail(explain(error));
  return ok(undefined);
}

const tableSchema = z.object({
  id: uuid.optional(),
  label: z.string().trim().min(1, "Give the table a name").max(40),
  shape: z.enum(["round", "rect", "long"]),
  chairs: z.number().int().min(1).max(MAX_CHAIRS),
  x: z.number().int().min(0).max(20000),
  y: z.number().int().min(0).max(20000),
  rotation: z.number().int().min(0).max(359),
  sortOrder: z.number().int().min(0).max(100000),
});

/**
 * Saves a table: its name, shape, chairs, place and turn. `isNew` adds it with the id the screen
 * gave it (so the screen can show it before the server answers). Returns its id.
 */
export async function saveTable(eventId: string, input: unknown, isNew = false): Promise<ActionResult<{ id: string }>> {
  const parsed = tableSchema.safeParse(input);
  if (!uuid.safeParse(eventId).success) return fail("That event doesn't exist");
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "That isn't a table");
  const wedding = await requireWedding();
  const supabase = await createClient();
  const t = parsed.data;
  const row = { label: t.label, shape: t.shape, chairs: t.chairs, x_cm: t.x, y_cm: t.y, rotation_deg: t.rotation, sort_order: t.sortOrder };
  if (t.id && !isNew) {
    const { data, error } = await supabase.from("seat_tables").update(row).eq("id", t.id).eq("event_id", eventId).select("id").maybeSingle();
    if (error) return fail(explain(error));
    if (!data) return fail("That table is no longer there.");
    return ok({ id: data.id });
  }
  const { data, error } = await supabase.from("seat_tables").insert({ ...row, ...(t.id ? { id: t.id } : {}), wedding_id: wedding.id, event_id: eventId }).select("id").single();
  if (error) return fail(explain(error));
  return ok({ id: data.id });
}

/** Deletes a table; its guests go back to the unseated list (their rows go with it). */
export async function deleteTable(eventId: string, tableId: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !uuid.safeParse(tableId).success) return fail("That table doesn't exist");
  await requireWedding();
  const supabase = await createClient();
  const { error } = await supabase.from("seat_tables").delete().eq("id", tableId).eq("event_id", eventId);
  if (error) return fail(explain(error));
  return ok(undefined);
}

const roomSchema = z.object({ width: z.number().int().min(300).max(20000), depth: z.number().int().min(300).max(20000) });

export async function setRoomSize(eventId: string, size: unknown): Promise<ActionResult> {
  const parsed = roomSchema.safeParse(size);
  if (!uuid.safeParse(eventId).success) return fail("That event doesn't exist");
  if (!parsed.success) return fail("A room is 3 m to 200 m each way");
  const wedding = await requireWedding();
  const supabase = await createClient();
  const { error } = await supabase
    .from("seat_rooms")
    .upsert({ wedding_id: wedding.id, event_id: eventId, width_cm: parsed.data.width, depth_cm: parsed.data.depth }, { onConflict: "event_id" });
  if (error) return fail(explain(error));
  return ok(undefined);
}

/** The plan as it is now, for the Refresh button and a tab coming back into view. */
export async function reloadSeatPlan(eventId: string): Promise<ActionResult<SeatPlan>> {
  if (!uuid.safeParse(eventId).success) return fail("That event doesn't exist");
  const wedding = await requireWedding();
  try {
    return ok(await getSeatPlan(wedding.id, eventId));
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't load the plan");
  }
}
