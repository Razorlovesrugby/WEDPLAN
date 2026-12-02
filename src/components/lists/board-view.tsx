"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { DndContext, useDraggable, useDroppable, type DragEndEvent } from "@dnd-kit/core";
import { setStatus } from "@/server/actions/lists";
import { DEFAULT_LIST_COLOR } from "@/lib/list-colors";
import { formatDate } from "@/lib/format";
import { assigneeLabel } from "@/lib/people";
import { Popover } from "@/components/ui/popover";
import { TaskPreviewPopup } from "./task-preview-popup";
import type { CollaboratorRow, ListItemStatus, PersonRow, TimelineItemView } from "@/lib/types/database";
import type { ItemWithList } from "./item-row";
import { stopDrag, useDragSensors } from "@/components/ui/use-drag-sensors";

/** Dot colours and empty-column lines are Folia's (spec 64 §3.3); the names stay WEDPLAN's. */
const COLUMNS: { status: ListItemStatus; label: string; dot: string; empty: string }[] = [
  { status: "not_started", label: "Not started", dot: "bg-status-grey", empty: "No tasks yet" },
  { status: "in_progress", label: "In progress", dot: "bg-status-blue", empty: "Drag a task here to start it" },
  { status: "done", label: "Done", dot: "bg-status-green", empty: "Drag here to mark complete" },
];

/**
 * Every item across every list (or one list), grouped by status. A sub-item
 * with sub-items of its own moving here is not possible — one level of
 * nesting only — but a parent's status can still be dragged manually; the
 * database's auto-derivation (spec 1, section 5a) will overwrite it again
 * the next time one of its sub-items' completion changes.
 */
export function BoardView({
  items: initialItems,
  lists,
  listId,
  collaborators,
  people,
  currentUserId,
  timezone,
  today,
}: {
  items: ItemWithList[];
  /** For the "All lists" select. */
  lists: { id: string; title: string }[];
  listId?: string;
  collaborators: CollaboratorRow[];
  people: PersonRow[];
  currentUserId?: string;
  timezone: string;
  /** Today in the wedding's timezone, "YYYY-MM-DD", for the overdue colour. */
  today: string;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<ItemWithList | null>(null);
  const [items, setItems] = useState(initialItems);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const byStatus = useMemo(() => {
    const map = new Map<ListItemStatus, ItemWithList[]>(COLUMNS.map((c) => [c.status, []]));
    for (const item of items) map.get(item.status)?.push(item);
    return map;
  }, [items]);

  /**
   * Shared by drag-between-columns and the "Move to…" select — the
   * touch-friendly fallback (spec 03 section 7, decision 6). Board status
   * isn't an adjacent-swap surface (there's no "next to where it is now"
   * between three named columns), so this is a destination picker rather
   * than up/down buttons.
   */
  function moveTo(itemId: string, nextStatus: ListItemStatus) {
    const item = items.find((i) => i.id === itemId);
    if (!item || item.status === nextStatus) return;

    const previousStatus = item.status;
    // optimistic — the card moves columns instantly, confirmed below
    setItems((current) => current.map((i) => (i.id === itemId ? { ...i, status: nextStatus } : i)));

    startTransition(async () => {
      const result = await setStatus(itemId, nextStatus);
      if (!result.ok) {
        setItems((current) => current.map((i) => (i.id === itemId ? { ...i, status: previousStatus } : i)));
        setError(result.error);
      } else {
        setError(null);
      }
    });
  }

  const sensors = useDragSensors({ sortable: false });

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    moveTo(String(active.id), String(over.id) as ListItemStatus);
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      ) : null}

      <div className="card p-4 sm:p-6">
        {/* The old "Every list / per-list" chips, as one select (spec 64 §3.3). Same choices, same addresses. */}
        <label className="mb-6 inline-flex items-center">
          <span className="sr-only">Show tasks from</span>
          <select
            value={listId ?? ""}
            onChange={(e) => router.push(e.target.value ? `/board?list=${e.target.value}` : "/board")}
            className="field !w-auto !rounded-full !px-4"
          >
            <option value="">All lists</option>
            {lists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.title}
              </option>
            ))}
          </select>
        </label>

        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
            {COLUMNS.map((column) => (
              <BoardColumn
                key={column.status}
                column={column}
                items={byStatus.get(column.status) ?? []}
                onMoveTo={moveTo}
                onPreview={setPreview}
                collaborators={collaborators}
                people={people}
                currentUserId={currentUserId}
                timezone={timezone}
                today={today}
              />
            ))}
          </div>
        </DndContext>
      </div>
      {/* Clicking a card (or ⋯ → Open preview) shows the task preview the calendar and timeline have (spec 64 §3.3). */}
      <TaskPreviewPopup item={preview ? toPreview(preview) : null} timezone={timezone} open={preview !== null} onClose={() => setPreview(null)} />
    </div>
  );
}

/** A board item in the shape the preview popup reads. */
function toPreview(item: ItemWithList): TimelineItemView {
  return {
    ...item,
    list_id: item.list_id,
    list_title: item.lists?.title ?? "",
    list_color: item.lists?.color ?? null,
    list_icon: item.lists?.icon ?? null,
  } as unknown as TimelineItemView;
}

function BoardColumn({
  column,
  items,
  onMoveTo,
  onPreview,
  collaborators,
  people,
  currentUserId,
  timezone,
  today,
}: {
  column: (typeof COLUMNS)[number];
  items: ItemWithList[];
  onMoveTo: (itemId: string, status: ListItemStatus) => void;
  onPreview: (item: ItemWithList) => void;
  collaborators: CollaboratorRow[];
  people: PersonRow[];
  currentUserId?: string;
  timezone: string;
  today: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.status });

  return (
    <section
      ref={setNodeRef}
      aria-label={column.label}
      className={`card min-h-[16rem] transition-colors duration-150 ${isOver ? "!border-app-primary" : ""}`}
    >
      <div className="flex h-12 items-center gap-2 border-b border-app-line px-4">
        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${column.dot}`} />
        <h2 className="truncate text-base font-semibold text-app-ink">{column.label}</h2>
        <span className="text-sm text-app-muted">({items.length})</span>
      </div>
      <div className="space-y-2 p-3">
        {items.length === 0 ? <p className="py-8 text-center text-sm text-app-faint">{column.empty}</p> : null}
        {items.map((item) => (
          <BoardCard
            key={item.id}
            item={item}
            onMoveTo={onMoveTo}
            onPreview={onPreview}
            assignee={assigneeLabel(item, collaborators, people, currentUserId)}
            timezone={timezone}
            today={today}
          />
        ))}
      </div>
    </section>
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "")).toUpperCase();
}

function BoardCard({
  item,
  onMoveTo,
  onPreview,
  assignee,
  timezone,
  today,
}: {
  item: ItemWithList;
  onMoveTo: (itemId: string, status: ListItemStatus) => void;
  onPreview: (item: ItemWithList) => void;
  assignee: string | null;
  timezone: string;
  today: string;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.id });
  const overdue = item.due_date !== null && item.status !== "done" && item.due_date < today;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined }}
      className={`relative rounded-[10px] border border-app-line bg-app-surface p-3 transition-shadow duration-150
        ${isDragging ? "z-10 scale-[1.02] shadow-[var(--app-shadow-float)]" : ""}`}
    >
      <div {...attributes} {...listeners} onClick={() => onPreview(item)} className="cursor-grab pr-7 active:cursor-grabbing">
        <p className="text-sm font-medium text-app-ink">
          {item.title}
          {item.flagged ? <span aria-label="Flagged"> ⚑</span> : null}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-app-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: item.lists?.color ?? DEFAULT_LIST_COLOR }}
            />
            {item.lists?.icon ? <span aria-hidden>{item.lists.icon}</span> : null}
            {item.lists?.title}
          </span>
          {item.due_date ? (
            <span className={overdue ? "text-red-600" : ""}>
              Due {formatDate(item.due_date, timezone, { day: "numeric", month: "short" })}
            </span>
          ) : null}
          {assignee ? (
            <span
              title={assignee}
              aria-label={`Assigned to ${assignee}`}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-app-fill text-[10px] font-medium text-app-ink"
            >
              {initials(assignee)}
            </span>
          ) : null}
        </p>
      </div>
      {/* The touch and keyboard way to change column (spec 03 section 7, decision 6; spec 45): the same three
          choices the select under each card had, now behind the card's ⋯. */}
      <div className="absolute right-2 top-2" {...stopDrag}>
        <Popover
          label={`Move "${item.title}" to a different column`}
          align="right"
          buttonClassName="flex h-7 w-7 items-center justify-center rounded-full text-app-muted hover:bg-app-fill/60 hover:text-app-ink"
          panelClassName="w-44 !p-1"
          trigger={<span aria-hidden>⋯</span>}
        >
          <button type="button" onClick={() => onPreview(item)} className="flex w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-app-fill/60">
            Open preview
          </button>
          <p className="px-3 py-1.5 text-xs text-app-muted">Move to…</p>
          {COLUMNS.map((c) => (
            <button
              key={c.status}
              type="button"
              disabled={c.status === item.status}
              aria-current={c.status === item.status ? "true" : undefined}
              onClick={() => onMoveTo(item.id, c.status)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-app-fill/60 disabled:cursor-default disabled:font-medium disabled:hover:bg-transparent"
            >
              <span aria-hidden className={`h-2 w-2 rounded-full ${c.dot}`} />
              {c.label}
            </button>
          ))}
        </Popover>
      </div>
    </div>
  );
}
