"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { setRoomLock } from "@/server/actions/seating-layouts";
import { isTypingTarget } from "@/lib/shortcuts";
import type { SeatingDayActivity, SeatingSnapshotSummary, ShareLinkSummary } from "@/server/queries/seating";
import { RAIL_PANELS, useRail, type RailPanel } from "./canvas-prefs";
import { DayActivityPanel } from "./day-activity-panel";
import { DeclinedSeats } from "./declined-seats";
import { ExportDialog } from "./export-dialog";
import { FoodPanel } from "./food-panel";
import { LayoutTabs } from "./layout-tabs";
import { LibraryPanel } from "./library-panel";
import { PrintMenu } from "./print-menu";
import { RulesPanel } from "./rules-panel";
import { SettingsPanel } from "./settings-panel";
import { useSeating } from "./seating-state";
import { ShareDialog } from "./share-dialog";
import { RevealPanel, SnapshotsPanel } from "./snapshots-panel";
import { SpaceTabs } from "./space-tabs";
import { StylesPanel } from "./styles-panel";
import { SummaryBar } from "./summary-bar";
import { Tray } from "./tray";
import { VenuePanel } from "./venue-panel";
import { RoomSettings } from "./room-view";

type Collaborators = { user_id: string; display_name: string | null; role: string }[];

/**
 * Focus mode (spec 59 A.1 and A.2): the Room view takes the whole browser
 * window. A thin top bar, a 48 px rail of icons that each open a 320 px panel
 * (over the plan's edge, or pinned beside it), and the plan filling the rest;
 * the inspector docks on the plan's right. `\` hides every panel. Nothing here
 * scrolls but the panels.
 */
export function FocusShell({
  eventName,
  timeZone,
  shareLinks,
  snapshots,
  dayActivity,
  collaborators,
  canEdit,
  printHref,
  unseated,
  onLeave,
  children,
}: {
  eventName: string;
  timeZone: string;
  shareLinks: ShareLinkSummary[];
  snapshots: SeatingSnapshotSummary[];
  dayActivity: SeatingDayActivity[];
  collaborators: Collaborators;
  canEdit: boolean;
  printHref: (view: string) => string;
  unseated: number;
  onLeave: () => void;
  children: ReactNode;
}) {
  const { eventId, error, setError, held, hold, tables, summary, assignments, move } = useSeating();
  const heldIsSeated = held ? held.guestIds.some((id) => assignments.some((a) => a.guestId === id)) : false;
  const [rail, setRail] = useRail();

  // Nothing scrolls but the panels: the page behind stays where it is.
  useEffect(() => {
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = was;
    };
  }, []);

  // `\` (or ⌘/Ctrl + .) hides the rail, inspector and tools so only the plan and the zoom remain; again brings them back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target as HTMLElement | null)) return;
      const command = e.metaKey || e.ctrlKey;
      if ((e.key === "\\" && !command && !e.altKey) || (command && e.key === ".")) {
        e.preventDefault();
        setRail({ hidden: !rail.hidden });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rail.hidden, setRail]);

  const open = (id: RailPanel) => setRail({ panel: rail.panel === id ? null : id });
  const panelOpen = !rail.hidden && rail.panel !== null;
  const panel = panelOpen ? (
    <PanelHost
      id={rail.panel!}
      pinned={rail.pinned}
      onPin={() => setRail({ pinned: !rail.pinned })}
      onClose={() => setRail({ panel: null })}
      canEdit={canEdit}
      snapshots={snapshots}
      dayActivity={dayActivity}
      collaborators={collaborators}
    />
  ) : null;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-app-panel" role="region" aria-label="Seating plan, full window">
      <TopBar eventName={eventName} timeZone={timeZone} shareLinks={shareLinks} collaborators={collaborators} printHref={printHref} unseated={unseated} onLeave={onLeave} hidden={rail.hidden} onShow={() => setRail({ hidden: false })} onHide={() => setRail({ hidden: true })} />
      <div className="relative flex min-h-0 flex-1">
        {!rail.hidden ? (
          <nav aria-label="Panels" className="z-20 m-4 flex w-12 shrink-0 flex-col items-stretch gap-0.5 self-start overflow-y-auto rounded-3xl border border-app-line bg-app-surface py-1.5 shadow-[var(--app-shadow-float)]">
            {RAIL_PANELS.filter((p) => canEdit || p.id !== "library").map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={rail.panel === p.id}
                aria-label={p.label}
                title={p.label}
                className={`mx-0.5 rounded-2xl px-0.5 py-2.5 text-center text-[0.62rem] leading-tight transition-colors duration-150 ${rail.panel === p.id ? "bg-app-fill font-semibold text-app-ink" : "text-app-muted hover:bg-app-fill/60 hover:text-app-ink"}`}
                onClick={() => open(p.id)}
              >
                {p.label}
              </button>
            ))}
          </nav>
        ) : null}
        {panel && rail.pinned ? panel : null}
        <main className="relative min-w-0 flex-1">
          {error || held ? (
            <div className="pointer-events-none absolute inset-x-0 top-2 z-30 flex flex-col items-center gap-1.5 px-3">
              {error ? (
                <p role="alert" className="pointer-events-auto flex max-w-xl items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 shadow-[var(--app-shadow-float)]">
                  <span className="flex-1">{error}</span>
                  <button type="button" className="underline" onClick={() => setError(null)}>
                    Dismiss
                  </button>
                </p>
              ) : null}
              {held ? (
                <div className="pointer-events-auto flex items-center gap-2 rounded-xl bg-app-toggle-active px-4 py-2.5 text-sm text-white shadow-[var(--app-shadow-float)]">
                  <span>
                    Holding <strong>{held.label}</strong> — tap a chair or table to seat them.
                  </span>
                  <button type="button" className="underline" onClick={() => hold(null)}>
                    Put down
                  </button>
                  {heldIsSeated ? (
                    <button type="button" className="underline" onClick={() => (move(held.guestIds, null), hold(null))}>
                      Unseat
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          {children}
          {/* Spec 65 §3.5: the plan's totals as a read-only pill, bottom left. */}
          {rail.hidden ? null : (
            <p
              aria-label="Plan summary"
              className="pointer-events-none absolute bottom-[5.75rem] left-4 z-20 rounded-full border border-app-line bg-app-surface px-4 py-1.5 text-[13px] tabular-nums text-app-ink shadow-[var(--app-shadow-float)]"
            >
              {tables.length} {tables.length === 1 ? "table" : "tables"} · {summary.seated + summary.emptyChairs} chairs · {summary.seated} seated
            </p>
          )}
        </main>
        {panel && !rail.pinned ? <div className="absolute inset-y-0 left-[5rem] z-30 flex">{panel}</div> : null}
      </div>
      <span className="sr-only">Event {eventId}</span>
    </div>
  );
}

/** The 44 px bar: back, the event, the layout and room, undo, whether it's saved, then the things you do with the finished plan. */
function TopBar({
  eventName,
  timeZone,
  shareLinks,
  collaborators,
  printHref,
  unseated,
  onLeave,
  hidden,
  onShow,
  onHide,
}: {
  eventName: string;
  timeZone: string;
  shareLinks: ShareLinkSummary[];
  collaborators: Collaborators;
  printHref: (view: string) => string;
  unseated: number;
  onLeave: () => void;
  hidden: boolean;
  onShow: () => void;
  onHide: () => void;
}) {
  const { eventId, data, undo, redo, canUndo, canRedo, undoLabel, redoLabel, saving, setError } = useSeating();
  const router = useRouter();
  const [lockPending, startTransition] = useTransition();
  const current = data.layouts.find((l) => l.id === data.layoutId) ?? null;
  const space = data.spaces.find((s) => s.id === data.spaceId) ?? data.spaces[0] ?? null;
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-app-line bg-app-surface px-3 text-sm">
      <button type="button" className="btn py-1" onClick={onLeave} title="Back to the seating page (Esc)">
        ← Seating
      </button>
      <strong className="hidden max-w-[12rem] truncate text-[15px] font-semibold text-app-ink md:inline" title={eventName}>
        {eventName}
      </strong>
      <Popover label={`${current?.name ?? "Layout"}${current && !current.isLive ? " (draft)" : ""}${current?.lockedAt ? " 🔒" : ""}`} title="Layouts: the live one, and drafts to try">
        <LayoutTabs collaborators={collaborators} timeZone={timeZone} />
      </Popover>
      {data.spaces.length > 0 ? (
        <Popover label={space?.name ?? "Room"} title="Rooms of this layout">
          <SpaceTabs editable />
        </Popover>
      ) : null}
      <div className="ml-1 flex items-center gap-1">
        <button type="button" className="btn py-1" disabled={!canUndo} onClick={undo} title="Undo (Ctrl or ⌘ Z)" aria-label="Undo">
          ↶
        </button>
        <button type="button" className="btn py-1" disabled={!canRedo} onClick={redo} title="Redo (Shift Ctrl or ⌘ Z)" aria-label="Redo">
          ↷
        </button>
        <span className="hidden max-w-[14rem] truncate text-xs text-app-muted lg:inline" aria-live="polite">
          {saving ? "Saving…" : undoLabel ?? (redoLabel ? `Undone: ${redoLabel}` : "All changes saved")}
        </span>
      </div>
      <div className="ml-auto flex items-center gap-1">
        {/* A button as well as the key (spec 60 B.2): on a tablet there is no \ key. */}
        <button type="button" className="btn py-1" onClick={hidden ? onShow : onHide} title={hidden ? "Bring the panels back (\\)" : "Hide the rail, panels and inspector to see more of the plan (\\)"}>
          {hidden ? "Show panels" : "Hide panels"}
        </button>
        {current ? (
          <button
            type="button"
            className="btn py-1"
            disabled={lockPending}
            aria-pressed={Boolean(current.lockedAt)}
            title={current.lockedAt ? "Unlock the room so walls, furniture and décor can move again" : "Hold the walls, furniture and décor still. Seating carries on."}
            onClick={() =>
              startTransition(async () => {
                const r = await setRoomLock(eventId, current.id, !current.lockedAt);
                if (!r.ok) setError(r.error ?? "That didn't work");
                router.refresh();
              })
            }
          >
            {current.lockedAt ? "🔒 Unlock room" : "Lock room"}
          </button>
        ) : null}
        <ShareDialog links={shareLinks} timeZone={timeZone} />
        <ExportDialog eventName={eventName} />
        <PrintMenu eventId={eventId} printHref={printHref} unseated={unseated} />
      </div>
    </header>
  );
}

/** A top-bar button that opens a floating panel: for the layout and room controls, which are bigger than a bar. */
function Popover({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" className="inline-flex max-w-[12rem] items-center gap-1 truncate rounded-b-lg border-t-2 border-app-primary px-3 py-2.5 text-[15px] font-medium text-app-ink hover:bg-app-fill/50" aria-expanded={open} aria-haspopup="dialog" title={title} onClick={() => setOpen((o) => !o)}>
        {label} <span aria-hidden>▾</span>
      </button>
      {open ? <div className="absolute left-0 top-full z-50 mt-1 max-h-[80vh] w-[min(38rem,92vw)] overflow-y-auto rounded-xl border border-app-line bg-app-surface p-3 shadow-[var(--app-shadow-float)]">{children}</div> : null}
    </div>
  );
}

function PanelHost({
  id,
  pinned,
  onPin,
  onClose,
  canEdit,
  snapshots,
  dayActivity,
  collaborators,
}: {
  id: RailPanel;
  pinned: boolean;
  onPin: () => void;
  onClose: () => void;
  canEdit: boolean;
  snapshots: SeatingSnapshotSummary[];
  dayActivity: SeatingDayActivity[];
  collaborators: Collaborators;
}) {
  const label = RAIL_PANELS.find((p) => p.id === id)!.label;
  return (
    <aside aria-label={label} className={`my-4 mr-0 flex max-h-[calc(100%-2rem)] w-80 shrink-0 flex-col self-start overflow-hidden rounded-xl border border-app-line bg-app-surface ${pinned ? "" : "shadow-[var(--app-shadow-float)]"}`}>
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-app-line px-3 text-sm">
        <h2 className="text-base font-semibold text-app-ink">{label}</h2>
        <button type="button" className={`ml-auto rounded px-1.5 text-xs ${pinned ? "bg-app-toggle-active text-white" : "text-app-muted hover:bg-app-fill/60"}`} aria-pressed={pinned} onClick={onPin} title={pinned ? "Unpin: float over the plan" : "Pin: keep beside the plan"}>
          {pinned ? "Pinned" : "Pin"}
        </button>
        <button type="button" className="rounded px-1.5 text-app-muted hover:bg-app-fill/60" onClick={onClose} aria-label={`Close ${label}`}>
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-2">
        {id === "guests" ? (
          <>
            <SummaryBar />
            <DeclinedSeats />
            <Tray />
          </>
        ) : id === "library" ? (
          canEdit ? (
            <LibraryPanel />
          ) : (
            <p className="p-2 text-sm text-app-muted">The Library is for placing things, which needs a laptop or tablet and a room that isn&rsquo;t locked.</p>
          )
        ) : id === "venue" ? (
          <>
            <VenuePanel editable={canEdit} />
            {canEdit ? <RoomSettings /> : null}
          </>
        ) : id === "styles" ? (
          <StylesPanel />
        ) : id === "food" ? (
          <FoodPanel defaultOpen />
        ) : id === "rules" ? (
          <RulesPanel defaultOpen />
        ) : id === "history" ? (
          <>
            <SnapshotsPanel snapshots={snapshots} collaborators={collaborators} defaultOpen />
            <DayActivityPanel activity={dayActivity} defaultOpen />
            <RevealPanel defaultOpen />
          </>
        ) : (
          <SettingsPanel defaultOpen />
        )}
      </div>
    </aside>
  );
}
