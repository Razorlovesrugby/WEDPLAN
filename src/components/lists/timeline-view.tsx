"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DndContext,
  useDraggable,
  useDroppable,
  type DragEndEvent
} from "@dnd-kit/core";
import { setDueDate } from "@/server/actions/lists";
import { listAccentBorderColor } from "@/lib/list-colors";
import { TaskPreviewPopup } from "./task-preview-popup";
import type { TimelineItemView } from "@/lib/types/database";
import { stopDrag, useDragSensors } from "@/components/ui/use-drag-sensors";

type Zoom = "week" | "month" | "quarter";

function parseIso(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
}
function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function mondayOf(date: Date): Date {
  const d = new Date(date);
  const dow = d.getUTCDay(); // 0 Sun .. 6 Sat
  const delta = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + delta);
  return d;
}

/**
 * Every dated item across every list, chronological, grouped/coloured by
 * list (spec 1, section 6). Clicking a card (rather than dragging it) opens
 * a read-only preview with a click-through to the task's real location on
 * /lists/[id] — same pattern as BudgetLinksPopup (spec 6). A distance
 * activation constraint on the pointer sensor keeps a plain click from
 * being swallowed as a zero-distance drag.
 */
export function TimelineView({
  items,
  budgetLinksByItem = {},
  timezone,
}: {
  items: TimelineItemView[];
  /** Budget lines linked to each item, keyed by list_item_id — spec 6, section 7's reverse badge. */
  budgetLinksByItem?: Record<string, { id: string; label: string }[]>;
  timezone: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlight");
  const [zoom, setZoom] = useState<Zoom>("month");
  const [error, setError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<TimelineItemView | null>(null);
  const [, startTransition] = useTransition();
  const sensors = useDragSensors({ sortable: false });

  useEffect(() => {
    if (!highlightId) return;
    document.getElementById(`timeline-item-${highlightId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId]);

  const buckets = useMemo(() => bucketize(items, zoom), [items, zoom]);

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    reschedule(String(active.id), String(over.id));
  }

  /** Shared by the drag and the 📅 button (spec 45). */
  function reschedule(itemId: string, targetDate: string) {
    const item = items.find((i) => i.id === itemId);
    if (!item || item.due_date === targetDate) return;

    startTransition(async () => {
      const result = await setDueDate(itemId, targetDate);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1" role="group" aria-label="Zoom">
          {(["week", "month", "quarter"] as const).map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoom(z)}
              aria-pressed={zoom === z}
              className={`btn px-3 py-1 text-xs capitalize ${zoom === z ? "!border-transparent !bg-app-toggle-active !text-white" : ""}`}
            >
              {z}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">Drag a card to a different column to reschedule it.</p>
      </div>

      {error ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      ) : null}

      {buckets.length === 0 ? (
        <p className="card p-6 text-sm text-muted">
          Nothing on the timeline yet. Set a due date on any item, anywhere, and it appears here.
        </p>
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="relative flex gap-3 overflow-x-auto pb-2">
            {buckets.map((bucket) => (
              <TimelineColumn
                key={bucket.key}
                bucket={bucket}
                budgetLinksByItem={budgetLinksByItem}
                highlightId={highlightId}
                onPreview={setPreviewItem}
                onReschedule={reschedule}
              />
            ))}
          </div>
        </DndContext>
      )}

      <TaskPreviewPopup item={previewItem} timezone={timezone} open={previewItem !== null} onClose={() => setPreviewItem(null)} />
    </div>
  );
}

type Bucket = { key: string; label: string; anchorDate: string; items: TimelineItemView[] };

function bucketize(items: TimelineItemView[], zoom: Zoom): Bucket[] {
  const map = new Map<string, Bucket>();
  for (const item of items) {
    const date = parseIso(item.due_date);
    let key: string;
    let label: string;
    let anchorDate: string;

    if (zoom === "week") {
      key = item.due_date;
      anchorDate = item.due_date;
      label = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(date);
    } else if (zoom === "month") {
      const monday = mondayOf(date);
      anchorDate = toIso(monday);
      key = anchorDate;
      label = `Week of ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(monday)}`;
    } else {
      const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
      anchorDate = toIso(first);
      key = anchorDate;
      label = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(first);
    }

    const bucket = map.get(key) ?? { key, label, anchorDate, items: [] };
    bucket.items.push(item);
    map.set(key, bucket);
  }
  return [...map.values()].sort((a, b) => (a.anchorDate < b.anchorDate ? -1 : 1));
}

function TimelineColumn({
  bucket,
  budgetLinksByItem,
  highlightId,
  onPreview,
  onReschedule,
}: {
  bucket: Bucket;
  budgetLinksByItem: Record<string, { id: string; label: string }[]>;
  highlightId: string | null;
  onPreview: (item: TimelineItemView) => void;
  onReschedule: (itemId: string, date: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: bucket.anchorDate });

  return (
    <div
      ref={setNodeRef}
      className={`w-56 shrink-0 rounded-lg border p-2 ${isOver ? "border-app-primary bg-app-primary/5" : "border-app-line bg-app-panel"}`}
    >
      <p className="mb-2 px-1 text-xs font-medium text-muted">
        {bucket.label} <span className="text-muted/70">· {bucket.items.length}</span>
      </p>
      <div className="space-y-1.5">
        {bucket.items.map((item) => (
          <TimelineCard
            key={item.id}
            item={item}
            budgetLinks={budgetLinksByItem[item.id] ?? []}
            highlighted={item.id === highlightId}
            onPreview={onPreview}
            onReschedule={onReschedule}
          />
        ))}
      </div>
    </div>
  );
}

function TimelineCard({
  item,
  budgetLinks,
  highlighted,
  onPreview,
  onReschedule,
}: {
  item: TimelineItemView;
  budgetLinks: { id: string; label: string }[];
  highlighted: boolean;
  onPreview: (item: TimelineItemView) => void;
  onReschedule: (itemId: string, date: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.id });
  const [picking, setPicking] = useState(false);

  return (
    <div
      id={`timeline-item-${item.id}`}
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => onPreview(item)}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        borderLeftColor: listAccentBorderColor(item.list_color, item.list_icon),
      }}
      className={`cursor-grab rounded-lg border border-l-4 border-app-line bg-app-surface px-2 py-1.5 text-xs active:cursor-grabbing
        ${isDragging ? "relative z-10 opacity-80 shadow-md" : ""}
        ${item.status === "done" ? "line-through opacity-60" : ""}
        ${highlighted ? "ring-2 ring-accent" : ""}`}
    >
      <div className="flex items-start justify-between gap-1">
        <p className="truncate font-medium">{item.title}</p>
        {/* Spec 45: change the date without dragging, as the calendar does. */}
        <button
          type="button"
          aria-label={`Change the date of "${item.title}"`}
          aria-expanded={picking}
          {...stopDrag}
          onClick={(event) => {
            event.stopPropagation();
            setPicking((was) => !was);
          }}
          className="flex-none leading-none text-muted hover:text-ink [@media(pointer:coarse)]:px-2 [@media(pointer:coarse)]:py-1"
        >
          📅
        </button>
      </div>
      {picking ? (
        <input
          type="date"
          defaultValue={item.due_date ?? ""}
          autoFocus
          aria-label={`New date for "${item.title}"`}
          {...stopDrag}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            if (event.target.value) {
              onReschedule(item.id, event.target.value);
              setPicking(false);
            }
          }}
          onBlur={() => setPicking(false)}
          className="field my-1 w-full px-1 py-0.5 text-[10px]"
        />
      ) : null}
      <p className="truncate text-muted">
        {item.list_icon ? <span aria-hidden>{item.list_icon} </span> : null}
        {item.list_title}
        {item.flagged ? " · ⚑" : ""}
        {item.priority > 0 ? ` · ${"!".repeat(item.priority)}` : ""}
      </p>
      {budgetLinks.length > 0 ? (
        <p className="mt-0.5 truncate">
          {budgetLinks.map((link) => (
            <a
              key={link.id}
              href={`/budget?item=${link.id}`}
              className="rounded bg-tierA/10 px-1 py-0.5 text-tierA hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              💰 {link.label}
            </a>
          ))}
        </p>
      ) : null}
    </div>
  );
}
