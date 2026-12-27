"use client";

import { memo, useEffect, useMemo, useRef, useState, type Dispatch, type KeyboardEvent, type PointerEvent, type SetStateAction } from "react";
import {
  DEPTH,
  nearestGap,
  occupants,
  placeOn,
  SEAT_R,
  seatCount,
  seatKey,
  seatsOf,
  sizeOf,
  TIGHT,
  uOutline,
  zoomAt,
  type Plan,
  type PlanTable,
  type Seat,
  type SeatGuest,
  type View,
} from "@/lib/seating/plan";

export type Step = "tables" | "seats";
type Point = { x: number; y: number };
type Press = { at: Point; view: View; seat: Seat | null; tableId: string | null; tableAt: Point | null; moved: boolean; pinched: boolean };

/** Less than this much movement is a click. */
const CLICK_PX = 6;
/** First names fit in the chairs from this zoom on; below it, initials. */
const NAMES_FROM = 0.8;

const INK = "rgb(var(--app-ink))";
const MUTED = "rgb(var(--app-muted))";
const PRIMARY = "rgb(var(--app-primary))";
const EDGE = "#8d8d99";
const SEATED = "rgb(var(--callout-green-button))";
const PROBLEM = "#b4560b";

const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? (words[words.length - 1]![0] ?? "") : "")).toUpperCase();
};

/**
 * The open floor (spec 75). One Pointer Events path for mouse, finger, pen and
 * trackpad. In the Tables step a press on a table drags it, and `onMoveTable`
 * is called once, on release. In the Seats step nothing here can move a table:
 * a drag always pans. Two fingers pinch; a wheel pans; Ctrl + wheel and
 * WebKit's gesture events (iPad trackpads) zoom.
 */
export function Floor({
  step,
  plan,
  guests,
  selectedId,
  held,
  picked,
  view,
  setView,
  onSeat,
  onTable,
  onFloor,
  onPan,
  onMoveTable,
}: {
  step: Step;
  plan: Plan;
  guests: ReadonlyMap<string, SeatGuest>;
  selectedId: string | null;
  held: readonly string[];
  picked: Seat | null;
  view: View;
  setView: Dispatch<SetStateAction<View | null>>;
  onSeat: (seat: Seat) => void;
  onTable: (tableId: string) => void;
  onFloor: () => void;
  onPan: () => void;
  onMoveTable: (tableId: string, x: number, y: number) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const fingers = useRef(new Map<number, Point>());
  const press = useRef<Press | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);

  const tables = useMemo(
    () => (drag ? plan.tables.map((table) => (table.id === drag.id ? { ...table, x: drag.x, y: drag.y } : table)) : plan.tables),
    [plan.tables, drag],
  );

  const pointOf = (event: { clientX: number; clientY: number }): Point => {
    const box = svg.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  // React's wheel listener is passive, so the page would scroll too; these are added by hand.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const at = (event: { clientX: number; clientY: number }) => {
      const box = el.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) setView((v) => v && zoomAt(v, Math.exp(-event.deltaY * 0.01), at(event)));
      else setView((v) => v && { ...v, x: v.x - event.deltaX, y: v.y - event.deltaY });
      onPan();
    };
    let last = 1;
    type Gesture = Event & { scale: number; clientX: number; clientY: number };
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      last = 1;
    };
    const onGesture = (event: Event) => {
      event.preventDefault();
      if (fingers.current.size > 1) return; // two fingers on the glass: the pointer path has it
      const { scale } = event as Gesture;
      const factor = scale / last;
      last = scale;
      setView((v) => v && zoomAt(v, factor, at(event as Gesture)));
      onPan();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", onGestureStart);
    el.addEventListener("gesturechange", onGesture);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onGestureStart);
      el.removeEventListener("gesturechange", onGesture);
    };
  }, [setView, onPan]);

  const targetOf = (target: EventTarget): { seat: Seat | null; tableId: string | null } => {
    const el = target as Element;
    const chair = el.closest<SVGGElement>("[data-side]");
    const tableId = el.closest<SVGGElement>("[data-table]")?.dataset.table ?? null;
    return {
      tableId,
      seat: chair && tableId && step === "seats" ? { tableId, side: chair.dataset.side!, seat: Number(chair.dataset.seat) } : null,
    };
  };

  function down(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const at = pointOf(event);
    fingers.current.set(event.pointerId, at);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (fingers.current.size > 1) {
      if (press.current) press.current.pinched = true;
      setDrag(null);
      return;
    }
    const target = targetOf(event.target);
    const table = step === "tables" ? plan.tables.find((t) => t.id === target.tableId) : undefined;
    press.current = { at, view, ...target, tableAt: table ? { x: table.x, y: table.y } : null, moved: false, pinched: false };
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const was = fingers.current.get(event.pointerId);
    if (!was) return;
    const at = pointOf(event);
    fingers.current.set(event.pointerId, at);
    const now = press.current;
    if (fingers.current.size === 2) {
      const other = [...fingers.current].find(([id]) => id !== event.pointerId)![1];
      const factor = Math.hypot(at.x - other.x, at.y - other.y) / (Math.hypot(was.x - other.x, was.y - other.y) || 1);
      const middle = { x: (at.x + other.x) / 2, y: (at.y + other.y) / 2 };
      setView((v) => v && zoomAt({ ...v, x: v.x + (at.x - was.x) / 2, y: v.y + (at.y - was.y) / 2 }, factor, middle));
      onPan();
      return;
    }
    if (!now || now.pinched) return;
    const dx = at.x - now.at.x;
    const dy = at.y - now.at.y;
    if (!now.moved) {
      if (Math.hypot(dx, dy) < CLICK_PX) return;
      now.moved = true;
      if (now.tableAt) onTable(now.tableId!);
      else onPan();
    }
    if (now.tableAt) {
      const place = (start: number, by: number) => Math.round((start + by / now.view.k) / 10) * 10;
      setDrag({ id: now.tableId!, x: place(now.tableAt.x, dx), y: place(now.tableAt.y, dy) });
    } else {
      setView((v) => v && { ...v, x: now.view.x + dx, y: now.view.y + dy });
    }
  }

  function up(event: PointerEvent<SVGSVGElement>) {
    if (!fingers.current.delete(event.pointerId) || fingers.current.size > 0) return;
    const now = press.current;
    press.current = null;
    setDrag(null);
    if (!now || now.pinched || event.type === "pointercancel") return;
    if (now.moved) {
      if (drag) onMoveTable(drag.id, drag.x, drag.y);
    } else if (now.seat) onSeat(now.seat);
    else if (now.tableId) onTable(now.tableId);
    else onFloor();
  }

  function key(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const { seat, tableId } = targetOf(event.target);
    if (!seat && !tableId) return;
    event.preventDefault();
    if (seat) onSeat(seat);
    else if (tableId) onTable(tableId);
  }

  const selected = step === "tables" ? tables.find((table) => table.id === selectedId) : undefined;
  const gap = useMemo(() => (selected ? nearestGap(selected, tables) : null), [selected, tables]);

  return (
    <svg
      ref={svg}
      role="group"
      aria-label="Floor plan"
      className="absolute inset-0 h-full w-full touch-none select-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
    >
      <defs>
        <pattern id="seating-grid" width={100} height={100} patternUnits="userSpaceOnUse" patternTransform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <path d="M100 0H0V100" fill="none" stroke="rgb(var(--app-line))" strokeWidth={1.5} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#seating-grid)" />
      <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        <Tables step={step} tables={tables} plan={plan} guests={guests} selectedId={selectedId} held={held} picked={picked} named={view.k >= NAMES_FROM} />
        {gap && gap.distance < 400 ? <Gap {...gap} /> : null}
      </g>
    </svg>
  );
}

function Gap({ distance, from, to }: { distance: number; from: Point; to: Point }) {
  const colour = distance < TIGHT ? PROBLEM : PRIMARY;
  const x = (from.x + to.x) / 2;
  const y = (from.y + to.y) / 2;
  return (
    <g pointerEvents="none">
      <path d={`M${from.x} ${from.y}L${to.x} ${to.y}`} stroke={colour} strokeWidth={4} />
      <rect x={x - 40} y={y - 17} width={80} height={34} rx={17} fill={colour} />
      <Words x={x} y={y} size={21} fill="#fff" bold>
        {`${(distance / 100).toFixed(1)} m`}
      </Words>
    </g>
  );
}

function Words({ x, y, size, fill, bold, children }: { x: number; y: number; size: number; fill: string; bold?: boolean; children: string }) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={bold ? 600 : 400} fill={fill} textAnchor="middle" dominantBaseline="central" pointerEvents="none">
      {children}
    </text>
  );
}

/** Drawn apart from the view, so panning and zooming redraw nothing in it. */
const Tables = memo(function Tables({
  step,
  tables,
  plan,
  guests,
  selectedId,
  held,
  picked,
  named,
}: {
  step: Step;
  tables: readonly PlanTable[];
  plan: Plan;
  guests: ReadonlyMap<string, SeatGuest>;
  selectedId: string | null;
  held: readonly string[];
  picked: Seat | null;
  named: boolean;
}) {
  const taken = useMemo(() => occupants(plan.seats), [plan.seats]);
  const pickedKey = picked ? seatKey(picked) : null;
  const seating = step === "seats";

  return tables.map((table) => {
    const spots = seatsOf(table);
    const seatedHere = spots.filter((spot) => taken.has(seatKey({ tableId: table.id, ...spot }))).length;
    const total = seatCount(table);
    const isSelected = !seating && table.id === selectedId;
    return (
      <g
        key={table.id}
        data-table={table.id}
        className={seating ? "cursor-pointer" : "cursor-grab"}
        {...(seating ? {} : { role: "button", tabIndex: 0, "aria-label": `${table.label}, ${total} seats`, "aria-pressed": isSelected })}
      >
        <TableTop table={table} selected={isSelected} under={seating ? `${seatedHere} of ${total}` : `${total} seats`} />
        {spots.map((spot, index) => {
          const key = seatKey({ tableId: table.id, ...spot });
          const guest = guests.get(taken.get(key) ?? "");
          if (!seating) {
            return (
              <circle key={key} cx={spot.x} cy={spot.y} r={SEAT_R} fill={guest ? "#c9d9cf" : "#fff"} stroke={guest ? "#c9d9cf" : "#c4c4cc"} strokeWidth={2.5} />
            );
          }
          const marked = key === pickedKey || (guest !== undefined && held.includes(guest.id));
          const open = held.length > 0 && !guest;
          const fill = guest ? (guest.problem ? PROBLEM : SEATED) : open ? "#efecf8" : "#fff";
          const first = guest?.name.split(/\s+/)[0] ?? "";
          return (
            <g
              key={key}
              data-side={spot.side}
              data-seat={spot.seat}
              role="button"
              tabIndex={0}
              aria-label={`${table.label}, seat ${index + 1}: ${guest ? `${guest.name}${guest.problem ? ` (${guest.problem})` : ""}` : "empty"}`}
            >
              {guest ? <title>{guest.problem ? `${guest.name}: ${guest.problem}` : guest.name}</title> : null}
              <circle
                cx={spot.x}
                cy={spot.y}
                r={SEAT_R}
                fill={fill}
                stroke={marked || open ? PRIMARY : guest ? fill : EDGE}
                strokeWidth={marked ? 7 : open ? 4 : 2.5}
              />
              <Words
                x={spot.x}
                y={spot.y}
                size={guest ? (named ? Math.min(17, 66 / Math.max(1, first.length)) : 19) : 26}
                fill={guest ? "#fff" : MUTED}
                bold={Boolean(guest)}
              >
                {guest ? (named ? first : initials(guest.name)) : "+"}
              </Words>
              {/* A bigger place to hit than the chair itself; seats are 60 cm apart. */}
              <circle cx={spot.x} cy={spot.y} r={30} fill="transparent" />
            </g>
          );
        })}
      </g>
    );
  });
});

function TableTop({ table, selected, under }: { table: PlanTable; selected: boolean; under: string }) {
  const { w, h } = sizeOf(table);
  const edge = { fill: "#fff", stroke: selected ? PRIMARY : EDGE, strokeWidth: selected ? 6 : 3 };
  const turned = `translate(${table.x} ${table.y}) rotate(${table.rotation})`;
  // A U's name goes on its top table; the others' in the middle.
  const at = placeOn(table, 0, table.shape === "u" ? (DEPTH - h) / 2 : 0);
  const label = table.label.replace(/^Table (?=\d+$)/, "");
  const room = table.shape === "round" ? w * 0.85 : table.rotation % 180 === 0 ? w * 0.85 : table.rotation % 90 === 0 ? 70 : 130;
  const size = label.length < 3 ? 44 : Math.min(24, (room / label.length) * 1.7);
  return (
    <>
      {table.shape === "round" ? (
        <circle cx={table.x} cy={table.y} r={w / 2} {...edge} />
      ) : table.shape === "long" ? (
        <rect transform={turned} x={-w / 2} y={-h / 2} width={w} height={h} rx={8} {...edge} />
      ) : (
        <g transform={turned}>
          {/* The space inside a U is part of it, so it is easy to pick up. */}
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="transparent" />
          <path d={`M${uOutline({ w, h }).map((p) => p.join(" ")).join("L")}Z`} strokeLinejoin="round" {...edge} />
          <path d={`M${-w / 2} ${-h / 2 + DEPTH}h${DEPTH}M${w / 2} ${-h / 2 + DEPTH}h${-DEPTH}`} stroke={EDGE} strokeWidth={3} />
        </g>
      )}
      <Words x={at.x} y={at.y - 9} size={size} fill={INK} bold>
        {label}
      </Words>
      <Words x={at.x} y={at.y + 23} size={18} fill={MUTED}>
        {under}
      </Words>
    </>
  );
}
