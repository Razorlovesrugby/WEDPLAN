/**
 * The seating plan's pure logic (spec 75): chairs, who fits where, where each
 * chair is drawn, and the view's pan and zoom. No React, no Supabase.
 */

export type Shape = "round" | "rect" | "long";

export type PlanTable = {
  id: string;
  label: string;
  shape: Shape;
  chairs: number;
  x: number;
  y: number;
  rotation: number;
  sortOrder: number;
};

export type Placement = { guestId: string; tableId: string; chair: number };

export type PlanGuest = { id: string; name: string; householdId: string; householdName: string };

/** A guest's new place, or `tableId: null` to unseat them. */
export type Move = { guestId: string; tableId: string | null; chair: number | null };

export const MAX_CHAIRS = 30;
export const CHAIR_R = 22; // cm
const CHAIR_PITCH = 60; // cm of table edge per chair
const CHAIR_GAP = 12; // cm between table edge and chair

/** The chairs of a table nobody sits on, in order. */
export function freeChairs(table: PlanTable, placements: readonly Placement[]): number[] {
  const taken = new Set(placements.filter((p) => p.tableId === table.id).map((p) => p.chair));
  return Array.from({ length: table.chairs }, (_, i) => i).filter((i) => !taken.has(i));
}

export function occupant(placements: readonly Placement[], tableId: string, chair: number): string | null {
  return placements.find((p) => p.tableId === tableId && p.chair === chair)?.guestId ?? null;
}

/**
 * Seats `guestIds` at a table: from `startChair` (if given and free) onwards, then the
 * table's other free chairs in order. Null when they don't all fit; nobody moves then.
 * Guests already at this table keep their chairs out of the count only if they move.
 */
export function seatAtTable(
  guestIds: readonly string[],
  table: PlanTable,
  placements: readonly Placement[],
  startChair: number | null = null,
): Move[] | null {
  const others = placements.filter((p) => !guestIds.includes(p.guestId));
  const free = freeChairs(table, others);
  const ordered =
    startChair !== null && free.includes(startChair)
      ? [...free.filter((c) => c >= startChair), ...free.filter((c) => c < startChair)]
      : free;
  if (ordered.length < guestIds.length) return null;
  return guestIds.map((guestId, i) => ({ guestId, tableId: table.id, chair: ordered[i]! }));
}

/** Applies moves to the placements. */
export function applyMoves(placements: readonly Placement[], moves: readonly Move[]): Placement[] {
  const moved = new Set(moves.map((m) => m.guestId));
  const kept = placements.filter((p) => !moved.has(p.guestId));
  const added = moves.flatMap((m) => (m.tableId !== null && m.chair !== null ? [{ guestId: m.guestId, tableId: m.tableId, chair: m.chair }] : []));
  return [...kept, ...added];
}

/** The moves that put these guests back where they were before `moves`. */
export function undoMoves(before: readonly Placement[], moves: readonly Move[]): Move[] {
  return moves.map((m) => {
    const was = before.find((p) => p.guestId === m.guestId);
    return was ? { guestId: m.guestId, tableId: was.tableId, chair: was.chair } : { guestId: m.guestId, tableId: null, chair: null };
  });
}

/** Two seated guests change places. */
export function swapPlacements(placements: readonly Placement[], a: string, b: string): Placement[] {
  const pa = placements.find((p) => p.guestId === a);
  const pb = placements.find((p) => p.guestId === b);
  if (!pa || !pb) return [...placements];
  return placements.map((p) =>
    p.guestId === a ? { ...p, tableId: pb.tableId, chair: pb.chair } : p.guestId === b ? { ...p, tableId: pa.tableId, chair: pa.chair } : p,
  );
}

/** Placements of guests the screen knows; a soft-deleted guest's chair reads as empty. */
export function knownPlacements(placements: readonly Placement[], guests: readonly PlanGuest[]): Placement[] {
  const ids = new Set(guests.map((g) => g.id));
  return placements.filter((p) => ids.has(p.guestId));
}

/** Households in order of name, with their guests not yet seated. */
export function unseatedHouseholds(guests: readonly PlanGuest[], placements: readonly Placement[], query = ""): { id: string; name: string; guests: PlanGuest[] }[] {
  const seated = new Set(placements.map((p) => p.guestId));
  const q = query.trim().toLowerCase();
  const byHousehold = new Map<string, { id: string; name: string; guests: PlanGuest[] }>();
  for (const g of guests) {
    if (seated.has(g.id)) continue;
    if (q && !g.name.toLowerCase().includes(q) && !g.householdName.toLowerCase().includes(q)) continue;
    const h = byHousehold.get(g.householdId) ?? { id: g.householdId, name: g.householdName, guests: [] };
    h.guests.push(g);
    byHousehold.set(g.householdId, h);
  }
  return [...byHousehold.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The next free "Table n" label. */
export function nextTableLabel(tables: readonly PlanTable[]): string {
  const used = tables.map((t) => /^table\s+(\d+)$/i.exec(t.label)?.[1]).filter(Boolean).map(Number);
  return `Table ${(used.length ? Math.max(...used) : 0) + 1}`;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/** The table top: a circle's radius, or a rectangle's width and depth (before rotation). */
export function tableTop(shape: Shape, chairs: number): { kind: "circle"; r: number } | { kind: "rect"; w: number; d: number } {
  if (shape === "round") return { kind: "circle", r: Math.max(45, (chairs * CHAIR_PITCH) / (2 * Math.PI)) };
  if (shape === "rect") return { kind: "rect", w: Math.max(120, Math.ceil(chairs / 2) * CHAIR_PITCH), d: 90 };
  return { kind: "rect", w: Math.max(120, chairs * CHAIR_PITCH), d: 75 };
}

const turn = (x: number, y: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
};

/**
 * Where each chair's centre is, in room centimetres. Round: evenly around.
 * Rect: both long sides, chair 0 top left, filling the top side first.
 * Long (a head table): one side only, facing the room.
 */
export function chairPositions(table: Pick<PlanTable, "shape" | "chairs" | "x" | "y" | "rotation">): { x: number; y: number }[] {
  const top = tableTop(table.shape, table.chairs);
  const out: { x: number; y: number }[] = [];
  if (top.kind === "circle") {
    const r = top.r + CHAIR_GAP + CHAIR_R;
    for (let i = 0; i < table.chairs; i++) {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / table.chairs;
      out.push({ x: r * Math.cos(a), y: r * Math.sin(a) });
    }
  } else if (table.shape === "rect") {
    const perSide = Math.ceil(table.chairs / 2);
    const bottom = table.chairs - perSide;
    const offset = top.d / 2 + CHAIR_GAP + CHAIR_R;
    const along = (i: number, n: number) => -top.w / 2 + (top.w / n) * (i + 0.5);
    for (let i = 0; i < perSide; i++) out.push({ x: along(i, perSide), y: -offset });
    for (let i = 0; i < bottom; i++) out.push({ x: along(i, bottom), y: offset });
  } else {
    const offset = top.d / 2 + CHAIR_GAP + CHAIR_R;
    for (let i = 0; i < table.chairs; i++) out.push({ x: -top.w / 2 + (top.w / table.chairs) * (i + 0.5), y: offset });
  }
  return out.map((p) => {
    const t = turn(p.x, p.y, table.rotation);
    return { x: table.x + t.x, y: table.y + t.y };
  });
}

// ---------------------------------------------------------------------------
// The view: a viewBox in room centimetres
// ---------------------------------------------------------------------------

export type View = { x: number; y: number; w: number; h: number };

/** The whole room with a margin, at the screen's aspect (height / width). */
export function fitView(roomW: number, roomD: number, aspect: number): View {
  const margin = 100;
  const w0 = roomW + margin * 2;
  const h0 = roomD + margin * 2;
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : h0 / w0;
  const w = Math.max(w0, h0 / a);
  const h = w * a;
  return { x: (roomW - w) / 2, y: (roomD - h) / 2, w, h };
}

/** Zoom by `factor` (> 1 zooms in) keeping the room point `at` where it is on screen. Bounded to 1 m to 250 m across. */
export function zoomView(v: View, at: { x: number; y: number }, factor: number): View {
  const w = Math.min(25000, Math.max(100, v.w / factor));
  const k = w / v.w;
  return { x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k, w, h: v.h * k };
}

export function panView(v: View, dx: number, dy: number): View {
  return { ...v, x: v.x + dx, y: v.y + dy };
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function normaliseDegrees(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

/** Where a new table goes: the first spot on a 2.5 m grid clear of every table, else the room's middle. */
export function freeSpot(tables: readonly Pick<PlanTable, "x" | "y">[], room: { width: number; depth: number }): { x: number; y: number } {
  const step = 250;
  for (let y = step; y <= room.depth - step / 2; y += step) {
    for (let x = step; x <= room.width - step / 2; x += step) {
      if (tables.every((t) => Math.hypot(t.x - x, t.y - y) >= 350)) return { x, y };
    }
  }
  return { x: Math.round(room.width / 2), y: Math.round(room.depth / 2) };
}
