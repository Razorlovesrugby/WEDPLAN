"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import {
  CHAIR_R,
  chairPositions,
  clamp,
  fitView,
  occupant,
  panView,
  tableTop,
  zoomView,
  type PlanGuest,
  type PlanTable,
  type Placement,
  type View,
} from "@/lib/seating/plan";
import type { SeatPlan } from "@/server/queries/seating";
import { UnseatedList } from "./guests-view";
import type { Selection } from "./seating-screen";

type Point = { x: number; y: number };
type Gesture =
  | { kind: "table"; id: string; start: Point; origin: Point; moved: boolean }
  | { kind: "chair"; tableId: string; chair: number; start: Point; moved: boolean }
  | { kind: "floor"; start: Point; last: Point; moved: boolean };

const MOVE_PX = 6;

/**
 * The room drawn to scale (spec 75 §4.4). One Pointer Events path for finger,
 * mouse, pen and trackpad: a press on a table drags it (saved once, on release),
 * a press on the floor pans, two fingers pinch. A trackpad scrolls to pan; a
 * pinch arrives as Ctrl + wheel (Chrome, Firefox) or as WebKit gesture events
 * (Safari and Chrome on iPad), and both zoom.
 */
export function RoomView({
  plan,
  placements,
  guestById,
  selection,
  onGuest,
  onHousehold,
  onChair,
  onTable,
  onFloor,
  onMoveTable,
}: {
  plan: SeatPlan;
  placements: Placement[];
  guestById: Map<string, PlanGuest>;
  selection: Selection;
  onGuest: (id: string) => void;
  onHousehold: (ids: string[]) => void;
  onChair: (tableId: string, chair: number) => void;
  onTable: (tableId: string) => void;
  onFloor: () => void;
  onMoveTable: (table: PlanTable, x: number, y: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>(() => fitView(plan.room.width, plan.room.depth, 0.6));
  const [listOpen, setListOpen] = useState(true);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [pxPerCm, setPxPerCm] = useState(0.5);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ dist: number } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const aspect = () => {
    const svg = svgRef.current;
    return svg && svg.clientWidth > 0 ? svg.clientHeight / svg.clientWidth : 0.6;
  };
  const fit = () => setView(fitView(plan.room.width, plan.room.depth, aspect()));

  // Fit once the canvas has a size; keep the aspect (and the pixels per cm) as it resizes.
  useLayoutEffect(() => {
    setView(fitView(plan.room.width, plan.room.depth, aspect()));
    // Only on first paint: later room changes keep the person's own zoom.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const ro = new ResizeObserver(() => {
      if (svg.clientWidth === 0) return;
      setView((v) => ({ ...v, h: v.w * (svg.clientHeight / svg.clientWidth) }));
    });
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const svg = svgRef.current;
    if (svg && svg.clientWidth > 0) setPxPerCm(svg.clientWidth / view.w);
  }, [view.w]);

  /** Screen point → room centimetres. */
  const toRoom = (clientX: number, clientY: number): Point => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const toRoomRef = useRef(toRoom);
  toRoomRef.current = toRoom;

  // Wheel and WebKit gestures: listeners that can preventDefault, added once.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      if (e.ctrlKey) {
        setView(zoomView(v, toRoomRef.current(e.clientX, e.clientY), Math.exp(-e.deltaY * 0.01)));
      } else {
        const k = v.w / Math.max(1, svg.clientWidth);
        const unit = e.deltaMode === 1 ? 16 : 1;
        setView(panView(v, e.deltaX * k * unit, e.deltaY * k * unit));
      }
    };
    let lastScale = 1;
    let at: Point = { x: 0, y: 0 };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      lastScale = 1;
      const g = e as Event & { clientX?: number; clientY?: number };
      const r = svg.getBoundingClientRect();
      at = toRoomRef.current(g.clientX ?? r.left + r.width / 2, g.clientY ?? r.top + r.height / 2);
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const scale = (e as Event & { scale?: number }).scale ?? 1;
      setView((v) => zoomView(v, at, scale / lastScale));
      lastScale = scale;
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    svg.addEventListener("gesturestart", onGestureStart);
    svg.addEventListener("gesturechange", onGestureChange);
    return () => {
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("gesturestart", onGestureStart);
      svg.removeEventListener("gesturechange", onGestureChange);
    };
  }, []);

  // ---- pointers -------------------------------------------------------------
  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    svg.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y) };
      gesture.current = null;
      setDrag(null);
      return;
    }
    const start = { x: e.clientX, y: e.clientY };
    const target = (e.target as Element).closest("[data-chair],[data-table]");
    const chair = target?.getAttribute("data-chair");
    const tableId = target?.getAttribute("data-table");
    if (chair !== null && chair !== undefined && tableId) {
      gesture.current = { kind: "chair", tableId, chair: Number(chair), start, moved: false };
    } else if (tableId) {
      const t = plan.tables.find((x) => x.id === tableId);
      if (t) gesture.current = { kind: "table", id: t.id, start, origin: { x: t.x, y: t.y }, moved: false };
    } else {
      gesture.current = { kind: "floor", start, last: start, moved: false };
    }
  };

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const mid = toRoom((a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
      if (pinch.current.dist > 0) setView((v) => zoomView(v, mid, dist / pinch.current!.dist));
      pinch.current = { dist };
      return;
    }
    const g = gesture.current;
    if (!g) return;
    const far = Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) > MOVE_PX;
    if (!g.moved && !far) return;
    g.moved = true;
    const k = view.w / Math.max(1, svgRef.current?.clientWidth ?? 1);
    if (g.kind === "table") {
      setDrag({
        id: g.id,
        x: Math.round(clamp(g.origin.x + (e.clientX - g.start.x) * k, 0, plan.room.width)),
        y: Math.round(clamp(g.origin.y + (e.clientY - g.start.y) * k, 0, plan.room.depth)),
      });
    } else if (g.kind === "floor") {
      setView((v) => panView(v, -(e.clientX - g.last.x) * k, -(e.clientY - g.last.y) * k));
      g.last = { x: e.clientX, y: e.clientY };
    }
  };

  const onPointerUp = (e: RPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    if (pinch.current) {
      if (pointers.current.size === 0) pinch.current = null;
      return;
    }
    const g = gesture.current;
    gesture.current = null;
    if (!g || e.type === "pointercancel") return setDrag(null);
    if (g.kind === "table") {
      const t = plan.tables.find((x) => x.id === g.id);
      if (g.moved && drag && t && (drag.x !== t.x || drag.y !== t.y)) onMoveTable(t, drag.x, drag.y);
      else if (!g.moved) onTable(g.id);
      setDrag(null);
    } else if (!g.moved) {
      if (g.kind === "chair") onChair(g.tableId, g.chair);
      else onFloor();
    }
  };

  // ---- drawing --------------------------------------------------------------
  const selectedGuests = selection?.kind === "guests" ? selection.ids : [];
  const chairPx = CHAIR_R * 2 * pxPerCm;
  const labelFor = (name: string) => {
    if (chairPx < 26) return "";
    const first = name.split(" ")[0] ?? name;
    return chairPx < 48 ? first.slice(0, 1) : first.length > 8 ? `${first.slice(0, 7)}…` : first;
  };
  const textCm = (px: number) => Math.max(px / Math.max(pxPerCm, 0.01), 1);

  return (
    <div className="flex gap-3">
      {listOpen ? (
        <div className="hidden w-64 shrink-0 md:block">
          <div className="sticky top-3 flex max-h-[calc(100dvh-8rem)] flex-col">
            <UnseatedList plan={plan} placements={placements} selected={selectedGuests} onGuest={onGuest} onHousehold={onHousehold} />
          </div>
        </div>
      ) : null}
      <div className="relative min-w-0 flex-1">
        <svg
          ref={svgRef}
          role="application"
          aria-label="The room. Drag a table to move it; tap a chair to seat the selected guest."
          className="block h-[calc(100dvh-14rem)] min-h-[360px] w-full touch-none select-none rounded-xl border border-app-line bg-app-canvas"
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <rect x={0} y={0} width={plan.room.width} height={plan.room.depth} fill="white" stroke="#c9c4bb" strokeWidth={textCm(1.5)} />
          {plan.tables.map((t) => {
            const at = drag?.id === t.id ? { ...t, x: drag.x, y: drag.y } : t;
            const top = tableTop(t.shape, t.chairs);
            const chairs = chairPositions(at);
            const selected = selection?.kind === "table" && selection.id === t.id;
            const free = t.chairs - placements.filter((p) => p.tableId === t.id).length;
            return (
              <g key={t.id}>
                <g data-table={t.id} className="cursor-grab" transform={`rotate(${t.rotation} ${at.x} ${at.y})`}>
                  {top.kind === "circle" ? (
                    <circle cx={at.x} cy={at.y} r={top.r} fill="#f3efe8" stroke={selected ? "#2f5d50" : "#b9b2a6"} strokeWidth={textCm(selected ? 3 : 1.5)} />
                  ) : (
                    <rect x={at.x - top.w / 2} y={at.y - top.d / 2} width={top.w} height={top.d} rx={8} fill="#f3efe8" stroke={selected ? "#2f5d50" : "#b9b2a6"} strokeWidth={textCm(selected ? 3 : 1.5)} />
                  )}
                </g>
                <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize={textCm(13)} fill="#3b3a36" pointerEvents="none">
                  {t.label}
                </text>
                {selectedGuests.length > 0 && free > 0 ? (
                  <text x={at.x} y={at.y + textCm(15)} textAnchor="middle" dominantBaseline="central" fontSize={textCm(11)} fill="#2f5d50" pointerEvents="none">
                    {free} free
                  </text>
                ) : null}
                {chairs.map((c, chair) => {
                  const who = occupant(placements, t.id, chair);
                  const on = who !== null && selectedGuests.includes(who);
                  const name = who ? (guestById.get(who)?.name ?? "") : "";
                  return (
                    <g key={chair} data-table={t.id} data-chair={chair} className="cursor-pointer">
                      <title>{who ? name : `${t.label}, chair ${chair + 1}: empty`}</title>
                      <circle cx={c.x} cy={c.y} r={CHAIR_R + 8} fill="transparent" />
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={CHAIR_R}
                        fill={on ? "#2f5d50" : who ? "#dfe9e4" : "white"}
                        stroke={who ? "#2f5d50" : "#b9b2a6"}
                        strokeWidth={textCm(1.5)}
                        strokeDasharray={who ? undefined : `${textCm(3)} ${textCm(2)}`}
                      />
                      {who ? (
                        <text x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(CHAIR_R * 0.9, textCm(11))} fill={on ? "white" : "#1f3d34"} pointerEvents="none">
                          {labelFor(name)}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
        <div className="absolute right-2 top-2 flex gap-1">
          <button type="button" className="btn h-11 bg-white/90 md:inline-flex" onClick={() => setListOpen((o) => !o)} aria-pressed={listOpen}>
            {listOpen ? "Hide list" : "Show list"}
          </button>
          <button type="button" className="btn h-11 bg-white/90" onClick={() => setView((v) => zoomView(v, { x: v.x + v.w / 2, y: v.y + v.h / 2 }, 1.25))} aria-label="Zoom in">
            +
          </button>
          <button type="button" className="btn h-11 bg-white/90" onClick={() => setView((v) => zoomView(v, { x: v.x + v.w / 2, y: v.y + v.h / 2 }, 0.8))} aria-label="Zoom out">
            −
          </button>
          <button type="button" className="btn h-11 bg-white/90" onClick={fit}>
            Fit
          </button>
        </div>
      </div>
    </div>
  );
}
