/**
 * The seating plan's arithmetic (spec 75): where seats are, how big a table is,
 * every change to the plan, and the difference between two plans. Pure; the
 * screen shows a plan and saves differences, and does no sums of its own.
 * All lengths are centimetres; a table's place is its centre.
 */

export type Shape = "round" | "long" | "u";

/** Seats per side. Round: r. Long: a, b, and the ends y, z. U: outside lo, to, ro; inside li, ti, ri. */
export type Sides = Record<string, number>;

export type PlanTable = {
  id: string;
  label: string;
  shape: Shape;
  sides: Sides;
  /** Round: across. Long: length. U: across its end. 0 is as small as its seats allow, which is all the screen uses for now. */
  length: number;
  /** U only: the two side tables' length; 0 is as short as their seats allow. */
  arm: number;
  x: number;
  y: number;
  rotation: number;
};

export type Seat = { tableId: string; side: string; seat: number };
/** Who sits where, by guest id. */
export type Seats = Readonly<Record<string, Seat>>;
export type Plan = { tables: readonly PlanTable[]; seats: Seats };

export type SeatGuest = {
  id: string;
  name: string;
  householdId: string;
  householdName: string;
  /** Null when they are coming; otherwise why a seated guest needs a look. */
  problem: string | null;
};

export const SEAT_R = 24;
/** Room a person needs along a table's edge. */
const PER_PERSON = 60;
/** How deep a long table is, and each of a U's three. */
export const DEPTH = 80;
/** From a table's edge to the centre of a chair. */
const OUT = 32;
export const MAX_PER_SIDE = 60;

const n = (sides: Sides, key: string) => sides[key] ?? 0;
export const seatCount = (table: PlanTable) => Object.values(table.sides).reduce((sum, count) => sum + count, 0);
export const hasInside = (table: PlanTable) => n(table.sides, "li") + n(table.sides, "ti") + n(table.sides, "ri") > 0;

export type Size = { w: number; h: number };

/** A table's size: what was asked for, or more if its seats need it. */
export function sizeOf(table: PlanTable): Size {
  const s = table.sides;
  if (table.shape === "round") {
    const seats = n(s, "r");
    const minLength = Math.max(90, Math.ceil(((seats * 62) / Math.PI - PER_PERSON) / 10) * 10);
    const usual = seats < 7 ? 120 : seats < 9 ? 150 : 180;
    const w = Math.max(minLength, table.length || usual);
    return { w, h: w };
  }
  if (table.shape === "long") {
    const minLength = Math.max(120, Math.max(n(s, "a"), n(s, "b")) * PER_PERSON);
    return { w: Math.max(minLength, table.length), h: DEPTH };
  }
  const insideArms = Math.max(n(s, "li"), n(s, "ri"));
  // Room for two people back to back inside, or one and a way past.
  const inner = n(s, "li") && n(s, "ri") ? 340 : hasInside(table) ? 290 : 240;
  const minLength = Math.max(inner, n(s, "to") * PER_PERSON, n(s, "ti") * PER_PERSON + 2 * DEPTH);
  const minArm = Math.max(
    DEPTH + 120,
    Math.max(n(s, "lo"), n(s, "ro")) * PER_PERSON,
    DEPTH + insideArms * PER_PERSON + (n(s, "ti") && insideArms ? PER_PERSON : 0),
  );
  return { w: Math.max(minLength, table.length), h: Math.max(minArm, table.arm) };
}

export type SeatSpot = { side: string; seat: number; x: number; y: number };

/** Turns a point given from the table's own centre into a place on the floor. */
export function placeOn(table: PlanTable, x: number, y: number): { x: number; y: number } {
  const angle = (table.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: table.x + x * cos - y * sin, y: table.y + x * sin + y * cos };
}

/** Every seat of a table, in the order people sit along it: neighbours in the list are neighbours at the table. */
export function seatsOf(table: PlanTable): SeatSpot[] {
  const { w, h } = sizeOf(table);
  const X = w / 2;
  const Y = h / 2;
  const s = table.sides;
  const out: SeatSpot[] = [];
  /** `count` seats spread along a side; `at` is given how far along (0 to 1). */
  const row = (side: string, at: (along: number) => [number, number], backwards = false) => {
    const count = n(s, side);
    const spots = Array.from({ length: count }, (_, seat) => {
      const [x, y] = at((seat + 0.5) / count);
      return { side, seat, ...placeOn(table, x, y) };
    });
    out.push(...(backwards ? spots.reverse() : spots));
  };

  if (table.shape === "round") {
    const count = n(s, "r");
    for (let seat = 0; seat < count; seat += 1) {
      const angle = (seat / count) * 2 * Math.PI - Math.PI / 2;
      out.push({ side: "r", seat, ...placeOn(table, Math.cos(angle) * (X + OUT), Math.sin(angle) * (X + OUT)) });
    }
  } else if (table.shape === "long") {
    row("a", (p) => [-X + w * p, -Y - OUT]);
    row("z", () => [X + OUT, 0]);
    row("b", (p) => [-X + w * p, Y + OUT], true);
    row("y", () => [-X - OUT, 0]);
  } else {
    // The side tables run the whole way and the end table fits between them. Outside seats go right to the
    // corners; inside ones start clear of the end table and anyone sitting inside it.
    const top = -Y + DEPTH + (n(s, "ti") ? PER_PERSON : 0);
    row("lo", (p) => [-X - OUT, -Y + h * p], true);
    row("to", (p) => [-X + w * p, -Y - OUT]);
    row("ro", (p) => [X + OUT, -Y + h * p]);
    row("ri", (p) => [X - DEPTH - OUT, top + (Y - top) * p], true);
    row("ti", (p) => [-X + DEPTH + (w - 2 * DEPTH) * p, -Y + DEPTH + OUT], true);
    row("li", (p) => [-X + DEPTH + OUT, top + (Y - top) * p]);
  }
  return out;
}

/** A U's outline from its centre, starting bottom left. */
export function uOutline({ w, h }: { w: number; h: number }): [number, number][] {
  const X = w / 2;
  const Y = h / 2;
  return [[-X, Y], [-X, -Y], [X, -Y], [X, Y], [X - DEPTH, Y], [X - DEPTH, -Y + DEPTH], [-X + DEPTH, -Y + DEPTH], [-X + DEPTH, Y]];
}

/** A U's three tables: what to call each (by where it is on the floor, however the U is turned), who sits at it, and where it is from the centre. */
export function uTables(table: PlanTable): { name: string; sides: readonly [outside: string, inside: string]; x: number; y: number }[] {
  const { w, h } = sizeOf(table);
  const x = (w - DEPTH) / 2;
  const names = ["left", "top", "right", "bottom"];
  const turns = Math.round(table.rotation / 90);
  return [
    { name: names[turns % 4]!, sides: ["lo", "li"], x: -x, y: 0 },
    { name: "end", sides: ["to", "ti"], x: 0, y: (DEPTH - h) / 2 },
    { name: names[(turns + 2) % 4]!, sides: ["ro", "ri"], x, y: 0 },
  ];
}

/** "Table 4, seat 2", or on a U "Table 4 left, seat 2". */
export function seatName(table: PlanTable, seat: { side: string; seat: number }): string {
  const part = table.shape === "u" ? uTables(table).find((t) => t.sides.includes(seat.side)) : undefined;
  const spots = seatsOf(table).filter((spot) => !part || part.sides.includes(spot.side));
  return `${table.label}${part ? ` ${part.name}` : ""}, seat ${spots.findIndex((s) => s.side === seat.side && s.seat === seat.seat) + 1}`;
}

type Point = { x: number; y: number };

/** Points around a table and its chairs, for gaps and for fitting the plan on screen. */
export function edgeOf(table: PlanTable): Point[] {
  const { w, h } = sizeOf(table);
  const points = seatsOf(table).flatMap((spot) =>
    Array.from({ length: 8 }, (_, i) => ({ x: spot.x + SEAT_R * Math.cos((i * Math.PI) / 4), y: spot.y + SEAT_R * Math.sin((i * Math.PI) / 4) })),
  );
  if (table.shape === "round") {
    for (let i = 0; i < 24; i += 1) points.push(placeOn(table, (Math.cos((i * Math.PI) / 12) * w) / 2, (Math.sin((i * Math.PI) / 12) * h) / 2));
    return points;
  }
  const corners: [number, number][] =
    table.shape === "u" ? uOutline({ w, h }) : [[-w / 2, h / 2], [-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2]];
  corners.forEach(([x, y], i) => {
    const [nx, ny] = corners[(i + 1) % corners.length]!;
    for (let j = 0; j < 6; j += 1) points.push(placeOn(table, x + ((nx - x) * j) / 6, y + ((ny - y) * j) / 6));
  });
  return points;
}

// ---------------------------------------------------------------------------
// Reading a plan
// ---------------------------------------------------------------------------

export const seatKey = (seat: { tableId: string; side: string; seat: number }) => `${seat.tableId}:${seat.side}:${seat.seat}`;

/** Guest ids by the seat they are on. */
export function occupants(seats: Seats): Map<string, string> {
  return new Map(Object.entries(seats).map(([guestId, seat]) => [seatKey(seat), guestId]));
}

export function freeSeats(plan: Plan, table: PlanTable): SeatSpot[] {
  const taken = occupants(plan.seats);
  return seatsOf(table).filter((spot) => !taken.has(seatKey({ tableId: table.id, ...spot })));
}

/** The next empty seat at a table after this one, going round once. */
export function nextFreeSeat(plan: Plan, after: Seat): Seat | null {
  const table = plan.tables.find((t) => t.id === after.tableId);
  if (!table) return null;
  const spots = seatsOf(table);
  const from = spots.findIndex((spot) => spot.side === after.side && spot.seat === after.seat) + 1;
  const taken = occupants(plan.seats);
  const next = [...spots.slice(from), ...spots.slice(0, from)].find((spot) => !taken.has(seatKey({ tableId: table.id, ...spot })));
  return next ? { tableId: table.id, side: next.side, seat: next.seat } : null;
}

// ---------------------------------------------------------------------------
// Changing a plan: each returns a new one
// ---------------------------------------------------------------------------

/** Puts one guest on a seat. A seated guest swaps with whoever is there; one from the list sends them back to it. */
export function seatGuest(plan: Plan, guestId: string, seat: Seat): Plan & { displaced: string | null; swapped: boolean } {
  const there = occupants(plan.seats).get(seatKey(seat)) ?? null;
  if (there === guestId) return { ...plan, displaced: null, swapped: false };
  const from = plan.seats[guestId];
  const seats: Record<string, Seat> = { ...plan.seats };
  if (there) {
    if (from) seats[there] = from;
    else delete seats[there];
  }
  seats[guestId] = seat;
  return { tables: plan.tables, seats, displaced: there, swapped: Boolean(there && from) };
}

/** Seats several guests on a table's empty seats from `start` on, or nobody (null) if they don't all fit. */
export function seatTogether(plan: Plan, guestIds: readonly string[], table: PlanTable, start: { side: string; seat: number } | null): Plan | null {
  const spots = seatsOf(table);
  const from = start ? Math.max(0, spots.findIndex((spot) => spot.side === start.side && spot.seat === start.seat)) : 0;
  const taken = occupants(plan.seats);
  const free = [...spots.slice(from), ...spots.slice(0, from)].filter((spot) => !taken.has(seatKey({ tableId: table.id, ...spot })));
  if (free.length < guestIds.length) return null;
  const seats: Record<string, Seat> = { ...plan.seats };
  guestIds.forEach((id, i) => {
    seats[id] = { tableId: table.id, side: free[i]!.side, seat: free[i]!.seat };
  });
  return { tables: plan.tables, seats };
}

export function unseatGuest(plan: Plan, guestId: string): Plan {
  const { [guestId]: _gone, ...seats } = plan.seats;
  return { tables: plan.tables, seats };
}

/** Replaces the tables and unseats anyone whose seat is gone. */
export function withTables(plan: Plan, tables: readonly PlanTable[]): { plan: Plan; unseated: string[] } {
  const byId = new Map(tables.map((table) => [table.id, table]));
  const unseated: string[] = [];
  const seats: Record<string, Seat> = {};
  for (const [guestId, seat] of Object.entries(plan.seats)) {
    const table = byId.get(seat.tableId);
    if (table && seat.seat < n(table.sides, seat.side)) seats[guestId] = seat;
    else unseated.push(guestId);
  }
  return { plan: { tables, seats }, unseated };
}

/** The lowest "Table N" not used yet. */
export function nextLabel(tables: readonly PlanTable[]): string {
  const used = new Set(tables.map((table) => table.label));
  let i = 1;
  while (used.has(`Table ${i}`)) i += 1;
  return `Table ${i}`;
}

/** A sensible spread of `total` seats for a new table. */
export function spreadSeats(shape: Shape, total: number, bothSides: boolean): Sides {
  if (shape === "round") return { r: total };
  if (shape === "long") return { a: Math.ceil(total / 2), b: Math.floor(total / 2), y: 0, z: 0 };
  if (!bothSides) {
    const to = Math.round(total / 3);
    const lo = Math.ceil((total - to) / 2);
    return { lo, to, ro: total - to - lo, li: 0, ti: 0, ri: 0 };
  }
  // Five across the end, nobody inside it, and a seat fewer inside each side than outside, where the end table is.
  const to = 5;
  const inside = Math.max(0, Math.floor((total - to - 2) / 2));
  const outside = total - to - inside;
  return { lo: Math.ceil(outside / 2), to, ro: Math.floor(outside / 2), li: Math.ceil(inside / 2), ti: 0, ri: Math.floor(inside / 2) };
}

/** Clears a U's inside, or fills its two side tables with as many as they take. */
export function withInside(table: PlanTable, on: boolean): PlanTable {
  if (table.shape !== "u" || on === hasInside(table)) return table;
  if (!on) return { ...table, sides: { ...table.sides, li: 0, ti: 0, ri: 0 } };
  const arm = Math.max(1, Math.floor((sizeOf(table).h - DEPTH) / PER_PERSON));
  return { ...table, sides: { ...table.sides, li: arm, ti: 0, ri: arm } };
}

/** Roughly how far a table and its chairs reach from its centre. */
const reach = (table: PlanTable) => {
  const { w, h } = sizeOf(table);
  return (table.shape === "round" ? w / 2 : Math.hypot(w, h) / 2) + OUT + SEAT_R;
};

/** Where a new table goes: the clear spot nearest `near`. */
export function clearSpot(table: PlanTable, tables: readonly PlanTable[], near: Point): Point {
  const mine = reach(table) + 75;
  const clear = (p: Point) => tables.every((other) => Math.hypot(other.x - p.x, other.y - p.y) >= mine + reach(other));
  const start = { x: Math.round(near.x / 50) * 50, y: Math.round(near.y / 50) * 50 };
  for (let ring = 0; ring < 400; ring += 1) {
    let best: Point | null = null;
    for (let dx = -ring; dx <= ring; dx += 1) {
      for (let dy = -ring; dy <= ring; dy += Math.abs(dx) === ring ? 1 : Math.max(1, 2 * ring)) {
        const p = { x: start.x + dx * 50, y: start.y + dy * 50 };
        if (clear(p) && (!best || Math.hypot(p.x - near.x, p.y - near.y) < Math.hypot(best.x - near.x, best.y - near.y))) best = p;
      }
    }
    if (best) return best;
  }
  return start;
}

/** Several new tables, laid out in rows under everything already there. */
export function inRows(newTables: readonly PlanTable[], tables: readonly PlanTable[]): PlanTable[] {
  if (newTables.length === 0) return [];
  const box = boundsOf(tables) ?? { left: 0, right: 0, top: 0, bottom: -100 };
  const r = Math.max(...newTables.map(reach));
  const pitch = 2 * r + 100;
  const columns = Math.max(4, Math.floor((box.right - box.left + 100) / pitch));
  return newTables.map((table, i) => ({
    ...table,
    x: Math.round((box.left + r + (i % columns) * pitch) / 10) * 10,
    y: Math.round((box.bottom + 100 + r + Math.floor(i / columns) * pitch) / 10) * 10,
  }));
}

export function boundsOf(tables: readonly PlanTable[]): { left: number; right: number; top: number; bottom: number } | null {
  if (tables.length === 0) return null;
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (const { x, y } of tables.flatMap(edgeOf)) {
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
  }
  return box;
}

// ---------------------------------------------------------------------------
// Saving: the difference between two plans
// ---------------------------------------------------------------------------

export type PlanChange = {
  deleteTables: string[];
  tables: PlanTable[];
  unseat: string[];
  seat: ({ guestId: string } & Seat)[];
};

const sameTable = (a: PlanTable, b: PlanTable) =>
  a.label === b.label &&
  a.shape === b.shape &&
  a.length === b.length &&
  a.arm === b.arm &&
  a.x === b.x &&
  a.y === b.y &&
  a.rotation === b.rotation &&
  [...new Set([...Object.keys(a.sides), ...Object.keys(b.sides)])].every((key) => n(a.sides, key) === n(b.sides, key));

/** What must be saved to turn `before` into `after`, or null when they are the same. */
export function changeBetween(before: Plan, after: Plan): PlanChange | null {
  const old = new Map(before.tables.map((table) => [table.id, table]));
  const kept = new Set(after.tables.map((table) => table.id));
  const change: PlanChange = {
    deleteTables: before.tables.filter((table) => !kept.has(table.id)).map((table) => table.id),
    tables: after.tables.filter((table) => {
      const was = old.get(table.id);
      return !was || !sameTable(was, table);
    }),
    unseat: Object.keys(before.seats).filter((guestId) => !after.seats[guestId]),
    seat: Object.entries(after.seats)
      .filter(([guestId, seat]) => {
        const was = before.seats[guestId];
        return !was || seatKey(was) !== seatKey(seat);
      })
      .map(([guestId, seat]) => ({ guestId, ...seat })),
  };
  return change.deleteTables.length + change.tables.length + change.unseat.length + change.seat.length > 0 ? change : null;
}

// ---------------------------------------------------------------------------
// The view: screen = floor * scale + offset
// ---------------------------------------------------------------------------

export type View = { x: number; y: number; k: number };

export function zoomAt(view: View, factor: number, at: Point): View {
  const k = Math.min(3, Math.max(0.1, view.k * factor));
  return { k, x: at.x - ((at.x - view.x) * k) / view.k, y: at.y - ((at.y - view.y) * k) / view.k };
}

/** Everything on screen, clear of the bar at the top and the buttons at the bottom. */
export function fitView(tables: readonly PlanTable[], width: number, height: number): View {
  const box = boundsOf(tables);
  if (!box || width === 0 || height === 0) return { x: width / 2, y: height / 2, k: 0.6 };
  const k = Math.max(0.1, Math.min(width / (box.right - box.left + 100), (height - 130) / (box.bottom - box.top + 20), 1.3));
  return { k, x: (width - (box.left + box.right) * k) / 2, y: (height + 6 - (box.top + box.bottom) * k) / 2 };
}
