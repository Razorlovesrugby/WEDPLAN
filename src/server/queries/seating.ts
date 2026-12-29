import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { guestName } from "@/lib/format";
import type { Plan, Seat, SeatGuest } from "@/lib/seating/plan";

export type SeatingData = {
  plan: Plan;
  /** Everyone coming, plus anyone seated who no longer is (`problem` says why). */
  guests: SeatGuest[];
  /** Invited, and hasn't said yes or no. Always 0 for an event that doesn't ask. */
  waiting: number;
  /** When this was read, so a page restored from the browser's memory knows it is old. */
  readAt: number;
};

/**
 * One event's seating plan (spec 75): its tables, who sits where, and who can
 * be seated. `asksRsvp` false lists everyone invited, since nobody replies.
 */
export const getSeating = cache(async (weddingId: string, eventId: string, asksRsvp: boolean): Promise<SeatingData> => {
  const supabase = await createClient();
  const [tables, seats, guests, invites, rsvps] = await Promise.all([
    supabase
      .from("seat_tables")
      .select("id, label, shape, sides, length_cm, arm_cm, x_cm, y_cm, rotation_deg")
      .eq("wedding_id", weddingId)
      .eq("event_id", eventId)
      .order("created_at")
      .order("id"),
    supabase.from("seat_guests").select("guest_id, table_id, side, seat").eq("wedding_id", weddingId).eq("event_id", eventId),
    supabase
      .from("guests")
      .select("id, household_id, first_name, last_name, preferred_name, households(display_name)")
      .eq("wedding_id", weddingId)
      .is("deleted_at", null),
    supabase.from("v_guest_event_invites").select("guest_id, invited, excluded_from_counts").eq("wedding_id", weddingId).eq("event_id", eventId),
    supabase.from("rsvps").select("guest_id, status").eq("wedding_id", weddingId).eq("event_id", eventId),
  ]);
  for (const [what, read] of [["tables", tables], ["seats", seats], ["guests", guests], ["invitations", invites], ["replies", rsvps]] as const) {
    if (read.error) throw new Error(`Could not load ${what}: ${read.error.message}`);
  }

  type GuestRead = {
    id: string;
    household_id: string;
    first_name: string;
    last_name: string | null;
    preferred_name: string | null;
    households: { display_name: string } | null;
  };
  const everyone = (guests.data ?? []) as unknown as GuestRead[];
  const live = new Set(everyone.map((guest) => guest.id));
  // A deleted guest's seat reads as empty; the next save onto it frees it.
  const seated: Record<string, Seat> = {};
  for (const row of seats.data ?? []) {
    if (live.has(row.guest_id)) seated[row.guest_id] = { tableId: row.table_id, side: row.side, seat: row.seat };
  }

  const inviteOf = new Map((invites.data ?? []).map((row) => [row.guest_id, row]));
  const statusOf = new Map((rsvps.data ?? []).map((row) => [row.guest_id, row.status]));
  let waiting = 0;
  const problemOf = (guestId: string): string | null => {
    const invite = inviteOf.get(guestId);
    const status = statusOf.get(guestId) ?? "pending";
    if (!invite?.invited) return "Not invited";
    if (invite.excluded_from_counts) return "Can't come";
    if (status === "no") return "Said no";
    if (asksRsvp && status !== "yes") {
      waiting += 1;
      return "Hasn't said yes";
    }
    return null;
  };

  return {
    plan: {
      tables: (tables.data ?? []).map((row) => ({
        id: row.id,
        label: row.label,
        shape: row.shape,
        sides: row.sides,
        length: row.length_cm,
        arm: row.arm_cm,
        x: row.x_cm,
        y: row.y_cm,
        rotation: row.rotation_deg,
      })),
      seats: seated,
    },
    guests: everyone
      .map((guest) => ({
        id: guest.id,
        name: guestName(guest),
        householdId: guest.household_id,
        householdName: guest.households?.display_name ?? "No household",
        problem: problemOf(guest.id),
      }))
      .filter((guest) => guest.problem === null || seated[guest.id])
      .sort((a, b) => a.householdName.localeCompare(b.householdName) || a.householdId.localeCompare(b.householdId) || a.name.localeCompare(b.name)),
    waiting,
    readAt: Date.now(),
  };
});
