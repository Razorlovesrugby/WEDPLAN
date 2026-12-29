"use server";

import { z } from "zod";
import { MAX_PER_SIDE } from "@/lib/seating/plan";
import { createClient } from "@/lib/supabase/server";
import { getSeating, type SeatingData } from "@/server/queries/seating";
import { getEvents, requireWedding } from "@/server/queries/wedding";
import { fail, ok, type ActionResult } from "./result";

/**
 * The seating plan's one write and one reload (spec 75). The screen shows a
 * change at once and sends only the difference. Nothing here retries or calls
 * revalidatePath: the screen keeps its own state, and a revalidation would send
 * the whole page back with every click.
 */

const uuid = z.string().uuid();
const changeSchema = z.object({
  deleteTables: z.array(uuid).max(500),
  tables: z
    .array(
      z.object({
        id: uuid,
        label: z.string().trim().min(1, "Give the table a name").max(40, "That name is too long"),
        shape: z.enum(["round", "long", "u"]),
        sides: z.record(z.enum(["r", "a", "b", "y", "z", "lo", "to", "ro", "li", "ti", "ri"]), z.number().int().min(0).max(MAX_PER_SIDE)),
        length: z.number().int().min(0).max(5000),
        arm: z.number().int().min(0).max(5000),
        x: z.number().int().min(-100000).max(100000),
        y: z.number().int().min(-100000).max(100000),
        rotation: z.number().int().min(0).max(359),
      }),
    )
    .max(500),
  unseat: z.array(uuid).max(2000),
  seat: z.array(z.object({ guestId: uuid, tableId: uuid, side: z.string().max(2), seat: z.number().int().min(0).max(MAX_PER_SIDE) })).max(2000),
});

/** What a database refusal means to the person clicking. */
function explain(error: { code?: string; message: string }): string {
  if (error.code === "23505") return "Someone else just took that seat.";
  if (error.message.includes("seat_no_such_seat") || error.code === "23503") return "That seat is no longer there.";
  if (error.message.includes("seat_no_such_event")) return "That event doesn't exist.";
  return error.message;
}

export async function saveSeating(eventId: string, change: unknown): Promise<ActionResult> {
  const parsed = changeSchema.safeParse(change);
  if (!uuid.safeParse(eventId).success) return fail("That event doesn't exist.");
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "That isn't a seating change.");
  await requireWedding();
  const supabase = await createClient();
  const { error } = await supabase.rpc("seat_save", { p_event_id: eventId, p_change: parsed.data });
  if (error) return fail(explain(error));
  return ok(undefined);
}

/** The plan as it is now: when the tab comes back into view, and once after a failed save. */
export async function reloadSeating(eventId: string): Promise<ActionResult<SeatingData>> {
  const wedding = await requireWedding();
  const event = (await getEvents(wedding.id)).find((e) => e.id === eventId);
  if (!event) return fail("That event doesn't exist.");
  try {
    return ok(await getSeating(wedding.id, eventId, event.asks_rsvp));
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Couldn't load the plan.");
  }
}
