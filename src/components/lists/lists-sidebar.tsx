"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  DndContext,
  closestCenter,
  type DragEndEvent
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { reorderLists } from "@/server/actions/lists";
import { DEFAULT_LIST_COLOR } from "@/lib/list-colors";
import type { ListRow } from "@/lib/types/database";
import { useDragSensors } from "@/components/ui/use-drag-sensors";
import { RowMenu, moveItems, type RowMenuItem } from "@/components/ui/row-menu";

const SMART_VIEWS = [
  { view: "today", label: "Today" },
  { view: "scheduled", label: "Scheduled" },
  { view: "flagged", label: "Flagged" },
  { view: "all", label: "All" },
  { view: "mine", label: "Assigned to me" },
] as const;

/**
 * The smart views sit alongside the wedding's own lists, and are never
 * edited directly — they're filters, not storage (spec 1, section 1). The
 * lists themselves, since spec 12, can be dragged into whatever order the
 * planner wants under "Your lists" — `reorderLists` renumbers
 * `lists.sort_order`, the same column that already decided this order, just
 * never user-editable after creation until now.
 *
 * Spec 16 §1 drops the touch-friendly Move up/down buttons spec 12 built
 * alongside the drag handle — the handle plus dnd-kit's own keyboard
 * sortable interaction (already wired via `KeyboardSensor`) cover reordering
 * without them — and puts a live outstanding-item count in the space they
 * occupied instead.
 */
export function ListsSidebar({
  lists,
  openCounts = {},
}: {
  lists: ListRow[];
  /** list_id -> count of not-done items (including sub-items), spec 16 §1. Omitted counts render as 0. */
  openCounts?: Record<string, number>;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [orderOverride, setOrderOverride] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activeView = pathname === "/lists" ? (searchParams.get("view") ?? "today") : null;

  const listsById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const order = useMemo(() => {
    const committed = lists.map((l) => l.id);
    if (!orderOverride) return committed;
    const committedSet = new Set(committed);
    const kept = orderOverride.filter((id) => committedSet.has(id));
    for (const id of committed) if (!kept.includes(id)) kept.push(id);
    return kept;
  }, [lists, orderOverride]);

  const sensors = useDragSensors();

  function applyMove(from: number, to: number) {
    if (from < 0 || to < 0 || to >= order.length || from === to) return;
    const previous = order;
    const reordered = [...order];
    const [moved] = reordered.splice(from, 1);
    if (!moved) return;
    reordered.splice(to, 0, moved);
    setOrderOverride(reordered); // optimistic — confirmed or rolled back below

    startTransition(async () => {
      const result = await reorderLists(reordered);
      if (!result.ok) {
        setOrderOverride(previous);
        setError(result.error);
      } else {
        setError(null);
        router.refresh();
      }
    });
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    applyMove(order.indexOf(String(active.id)), order.indexOf(String(over.id)));
  }

  return (
    <nav aria-label="Lists" className="card w-full shrink-0 space-y-4 p-3 sm:w-60 sm:self-start">
      <div className="space-y-0.5">
        {SMART_VIEWS.map(({ view, label }) => (
          <Link
            key={view}
            href={`/lists?view=${view}`}
            aria-current={activeView === view ? "page" : undefined}
            className={`block rounded-[10px] px-3 py-2 text-sm transition-colors duration-150 ${
              activeView === view ? "bg-app-fill font-medium text-app-ink" : "text-app-ink hover:bg-app-fill/50"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      <div>
        <p className="mb-1 px-3 text-[13px] text-app-muted">My lists</p>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis]}
          onDragEnd={onDragEnd}
        >
          <SortableContext items={order} strategy={verticalListSortingStrategy}>
            <div className="space-y-0.5">
              {order.map((id, index) => {
                const list = listsById.get(id);
                if (!list) return null;
                return (
                  <SortableListLink
                    key={id}
                    list={list}
                    active={pathname === `/lists/${list.id}`}
                    openCount={openCounts[id] ?? 0}
                    moves={moveItems(index, order.length, (to) => applyMove(index, to))}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
        {lists.length === 0 ? <p className="px-2 text-xs text-muted">No lists yet.</p> : null}
        {error ? <p className="px-2 text-xs text-red-700">{error}</p> : null}
      </div>
    </nav>
  );
}

function SortableListLink({
  list,
  active,
  openCount,
  moves,
}: {
  list: ListRow;
  active: boolean;
  openCount: number;
  /** Spec 45: the same moves as a drag, by tap or keyboard. */
  moves: RowMenuItem[];
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: list.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-1 ${isDragging ? "z-10 opacity-90" : ""}`}
    >
      <button
        type="button"
        aria-label={`Reorder "${list.title}"`}
        className="shrink-0 cursor-grab px-0.5 text-xs text-muted hover:text-ink active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <Link
        href={`/lists/${list.id}`}
        aria-current={active ? "page" : undefined}
        className={`flex min-w-0 flex-1 items-center gap-2 rounded-[10px] px-3 py-2 text-sm transition-colors duration-150 ${
          active ? "bg-app-fill font-medium text-app-ink" : "text-app-ink hover:bg-app-fill/50"
        }`}
      >
        {/* A list is either a color or an emoji, never both — icon wins when set (spec 16 §2). */}
        {list.icon ? (
          <span aria-hidden>{list.icon}</span>
        ) : (
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: list.color ?? DEFAULT_LIST_COLOR }}
            aria-hidden
          />
        )}
        <span className="truncate">{list.title}</span>
      </Link>
      {/* Spec 16 §1 dropped the Move up/down buttons; spec 45 brings the moves back as one ⋯ menu, for iPad and keyboard. */}
      <span
        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
          openCount > 0 ? "bg-app-fill text-app-muted" : "text-app-faint"
        }`}
        title={`${openCount} outstanding ${openCount === 1 ? "task" : "tasks"}`}
      >
        {openCount}
      </span>
      <RowMenu label={`Move "${list.title}"`} items={moves} />
    </div>
  );
}
