import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { guestName } from "@/lib/format";
import type { PlanGuest, PlanTable, Placement, Shape } from "@/lib/seating/plan";

export type SeatPlan = {
  room: { width: number; depth: number };
  tables: PlanTable[];
  placements: Placement[];
  /** Who can be seated: invited to this event and not declined it, plus anyone already seated. */
  guests: PlanGuest[];
};

export const DEFAULT_ROOM = { width: 2000, depth: 1500 };

/**
 * One event's seating plan (spec 75), in four reads. A room with no row yet is
 * the default size; nothing is written on a read.
 */
export const getSeatPlan = cache(async (weddingId: string, eventId: string): Promise<SeatPlan> => {
  const supabase = await createClient();
  const [room, tables, seats, guests, invites] = await Promise.all([
    supabase.from("seat_rooms").select("width_cm, depth_cm").eq("wedding_id", weddingId).eq("event_id", eventId).maybeSingle(),
    supabase
      .from("seat_tables")
      .select("id, label, shape, chairs, x_cm, y_cm, rotation_deg, sort_order")
      .eq("wedding_id", weddingId)
      .eq("event_id", eventId)
      .order("sort_order")
      .order("created_at"),
    supabase.from("seat_guests").select("guest_id, table_id, chair").eq("wedding_id", weddingId).eq("event_id", eventId),
    supabase
      .from("guests")
      .select("id, household_id, first_name, last_name, preferred_name, households(display_name), rsvps(event_id, status)")
      .eq("wedding_id", weddingId)
      .is("deleted_at", null),
    supabase.from("v_guest_event_invites").select("guest_id, invited").eq("wedding_id", weddingId).eq("event_id", eventId),
  ]);
  for (const [what, r] of [["the room", room], ["tables", tables], ["seats", seats], ["guests", guests], ["invitations", invites]] as const) {
    if (r.error) throw new Error(`Could not load ${what}: ${r.error.message}`);
  }

  const placements: Placement[] = (seats.data ?? []).map((s) => ({ guestId: s.guest_id, tableId: s.table_id, chair: s.chair }));
  const seated = new Set(placements.map((p) => p.guestId));
  const invited = new Set((invites.data ?? []).filter((i) => i.invited).map((i) => i.guest_id));

  type GuestRead = {
    id: string;
    household_id: string;
    first_name: string;
    last_name: string | null;
    preferred_name: string | null;
    households: { display_name: string } | null;
    rsvps: { event_id: string; status: string }[] | null;
  };
  const list: PlanGuest[] = ((guests.data ?? []) as unknown as GuestRead[])
    .filter((g) => {
      if (seated.has(g.id)) return true;
      const declined = (g.rsvps ?? []).some((r) => r.event_id === eventId && r.status === "no");
      return invited.has(g.id) && !declined;
    })
    .map((g) => ({ id: g.id, name: guestName(g), householdId: g.household_id, householdName: g.households?.display_name ?? "No household" }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    room: room.data ? { width: room.data.width_cm, depth: room.data.depth_cm } : DEFAULT_ROOM,
    tables: (tables.data ?? []).map((t) => ({
      id: t.id,
      label: t.label,
      shape: t.shape as Shape,
      chairs: t.chairs,
      x: t.x_cm,
      y: t.y_cm,
      rotation: t.rotation_deg,
      sortOrder: t.sort_order,
    })),
    placements,
    guests: list,
  };
});
