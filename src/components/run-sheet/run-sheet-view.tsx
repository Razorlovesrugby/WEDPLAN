"use client";

import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RowMenu } from "@/components/ui/row-menu";
import { ButtonGroup } from "@/components/ui/button";
import { Popover } from "@/components/ui/popover";
import { PageHeader } from "@/components/ui/page-header";
import { PhoneAction } from "@/components/shell/phone-bar";
import { PromptBanner, promptActionClass } from "@/components/ui/prompt-banner";
import { peopleWithoutLink } from "@/lib/run-sheet/day-link-prompt";
import { stepDay } from "@/lib/run-sheet/day-nav";
import { formatTime, pluralise } from "@/lib/format";
import { utcToZonedInput } from "@/lib/timezone";
import {
  axisRange,
  dayKeyOf,
  dayWindow,
  daysWithItems,
  defaultDay,
  packLanes,
  type RunSheetAssignee,
  type RunSheetItem,
  type HelperGroup,
} from "@/lib/run-sheet";
import { runSheetHref, UNASSIGNED_WHO, type RunSheetParams } from "@/lib/run-sheet/view-params";
import { deleteRunSheetItem, duplicateRunSheetItem, moveRunSheetItem } from "@/server/actions/run-sheet";
import { RunSheetItemEditor } from "./item-editor";
import { PeopleView } from "./people-view";

const PX_PER_MINUTE = 1.2;

type EventOption = { id: string; name: string };

/**
 * The run sheet's Schedule and Who's doing what tabs (spec 56). What is shown
 * comes from the address (`params`), not from state, so every view can be
 * linked to; the day picker is the only thing held here.
 */
export function RunSheetView({
  mode,
  params,
  items,
  options,
  contacts,
  groups,
  linkStates,
  events,
  timeZone,
  weddingDate,
  canAddPeople,
  tabs,
}: {
  mode: "schedule" | "people";
  params: RunSheetParams;
  items: RunSheetItem[];
  options: RunSheetAssignee[];
  contacts: { id: string; label: string; phone: string }[];
  groups: HelperGroup[];
  linkStates: Record<string, "made" | "opened">;
  events: EventOption[];
  timeZone: string;
  weddingDate: string | null;
  canAddPeople: boolean;
  /** The Schedule · Who's doing what · Day links tabs, shown under the title (spec 66 §3.1). */
  tabs: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ item: RunSheetItem | null; startsAt?: string } | null>(null);

  const { view, who: filter, event: eventId } = params;
  const eventName = eventId ? (events.find((e) => e.id === eventId)?.name ?? "this event") : null;
  // The schedule can be narrowed to one event; the people view always shows the whole wedding.
  const shown = useMemo(
    () => (mode === "schedule" && eventId ? items.filter((i) => i.event_id === eventId) : items),
    [mode, eventId, items],
  );

  const days = useMemo(() => daysWithItems(shown.map((i) => ({ id: i.id, startsAt: i.starts_at, endsAt: i.ends_at })), timeZone), [shown, timeZone]);
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const day = chosenDay && days.includes(chosenDay) ? chosenDay : defaultDay(days, weddingDate);
  const dayItems = useMemo(
    () => (day ? shown.filter((i) => dayKeyOf(i.starts_at, timeZone) === day) : []),
    [shown, day, timeZone],
  );

  const matches = (item: RunSheetItem) =>
    !filter
      ? true
      : filter === UNASSIGNED_WHO
        ? item.assignees.length === 0
        : item.assignees.some((a) => a.key === filter);

  const usedPeople = useMemo(() => {
    const seen = new Map<string, RunSheetAssignee>();
    for (const item of items) for (const a of item.assignees) seen.set(a.key, a);
    return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [items]);

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "Something went wrong");
      else router.refresh();
    });
  }

  function menuFor(item: RunSheetItem) {
    return [
      { label: "Edit", onSelect: () => setEditor({ item }) },
      { label: "Earlier by 15 minutes", onSelect: () => run(() => moveRunSheetItem(item.id, -15)) },
      { label: "Later by 15 minutes", onSelect: () => run(() => moveRunSheetItem(item.id, 15)) },
      { label: "Duplicate", onSelect: () => run(() => duplicateRunSheetItem(item.id)) },
      {
        label: "Delete",
        onSelect: () => {
          if (window.confirm(`Delete "${item.title}"?`)) run(() => deleteRunSheetItem(item.id));
        },
      },
    ];
  }

  const conflicts = items.filter((i) => i.conflict).length;

  const here = mode === "schedule" ? "/run-sheet" : "/run-sheet/people";
  const goTo = (next: Partial<RunSheetParams>) => router.replace(runSheetHref(here, { ...params, ...next }));

  const linkCount = Object.keys(linkStates).length;
  const missingLinks = mode === "schedule" ? peopleWithoutLink(items, linkStates) : 0;
  const peopleHref = `/run-sheet?panel=people`;

  const addJob = () => setEditor({ item: null });
  const emptyAdd = (
    <button
      type="button"
      onClick={addJob}
      className="inline-flex h-10 items-center rounded-full border border-dashed border-app-line px-4 text-sm text-app-muted hover:bg-app-fill/50 hover:text-app-ink"
    >
      + Add job
    </button>
  );

  const viewLink = (v: "hours" | "list") => (
    <Link
      key={v}
      href={runSheetHref(here, { ...params, view: v })}
      replace
      aria-current={view === v ? "true" : undefined}
      className={`rounded-full px-4 py-1 text-sm transition-colors duration-150 ${
        view === v ? "bg-app-surface font-medium text-app-ink shadow-[var(--app-shadow-card)]" : "text-app-muted hover:text-app-ink"
      }`}
    >
      {v === "hours" ? "By the hour" : "List"}
    </Link>
  );

  const prevDay = stepDay(days, day, -1);
  const nextDay = stepDay(days, day, 1);
  const dayLabel = day
    ? new Date(`${day}T12:00:00Z`).toLocaleDateString("en-NZ", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : null;

  const eventSelect =
    events.length > 1 || eventId ? (
      <select
        aria-label="Event"
        className="field !h-9 !w-auto !rounded-full !px-3 !py-1 text-sm max-md:!h-11 max-md:!w-full"
        value={eventId ?? ""}
        onChange={(e) => goTo({ event: e.target.value || null })}
      >
        <option value="">All events</option>
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
    ) : null;
  const whoSelect = (
    <select
      aria-label="Show"
      className="field !h-9 !w-auto !rounded-full !px-3 !py-1 text-sm max-md:!h-11 max-md:!w-full"
      value={filter}
      onChange={(e) => goTo({ who: e.target.value })}
    >
      <option value="">Everyone</option>
      <option value={UNASSIGNED_WHO}>Unassigned</option>
      {usedPeople.map((p) => (
        <option key={p.key} value={p.key}>
          {p.label}
        </option>
      ))}
    </select>
  );
  const activeFilters = (eventId ? 1 : 0) + (filter ? 1 : 0);

  const body =
    items.length === 0 ? (
      <div className="flex flex-col items-center gap-4 px-4 py-12 text-center">
        <p className="text-[15px] text-app-muted">Nothing on the run sheet yet. Add the first job and give it a start and an end.</p>
        {emptyAdd}
      </div>
    ) : mode === "people" ? null : shown.length === 0 ? (
      <div className="flex flex-col items-center gap-4 px-4 py-12 text-center">
        <p className="text-[15px] text-app-muted">{eventName} has no jobs yet. Add one and it starts under this event.</p>
        {emptyAdd}
      </div>
    ) : view === "list" ? (
      <ListView items={shown} timeZone={timeZone} matches={matches} menuFor={menuFor} onOpen={(item) => setEditor({ item })} />
    ) : day ? (
      <Timeline
        day={day}
        items={dayItems}
        timeZone={timeZone}
        matches={matches}
        menuFor={menuFor}
        onOpen={(item) => setEditor({ item })}
        onCreate={(startsAt) => setEditor({ item: null, startsAt })}
      />
    ) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Run sheet"
        description="Plan your wedding day schedule"
        tabs={tabs}
        actions={
          <>
            {/* Spec 66 §3.1: a shorter way to the Day links tab, with how many people have one. */}
            <Link href="/run-sheet/links" className="btn">
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
                <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
              </svg>
              Day links{linkCount > 0 ? ` · ${linkCount}` : ""}
            </Link>
            {canAddPeople ? (
              <ButtonGroup>
                <Link href={peopleHref} className="btn">
                  People
                </Link>
                <Link href={`${peopleHref}&new=1`} className="btn" aria-label="Add a person">
                  +
                </Link>
              </ButtonGroup>
            ) : null}
            <button type="button" className="btn btn-primary max-md:hidden" onClick={addJob}>
              + Add job
            </button>
          </>
        }
      />

      <PhoneAction label="Add job" onClick={addJob} />
      {mode === "people" && canAddPeople ? (
        <Link href="/settings#people" className="inline-block text-sm underline">
          Add or edit people
        </Link>
      ) : null}

      {mode === "schedule" && missingLinks > 0 ? (
        <PromptBanner
          title={`${missingLinks} ${missingLinks === 1 ? "person with a job doesn't" : "people with jobs don't"} have a day link yet`}
          description="A day link gives each of them their own jobs, with a Start and Done button for each."
          action={
            <Link href="/run-sheet/links" className={promptActionClass}>
              See day links
            </Link>
          }
        />
      ) : null}

      {mode === "schedule" && conflicts > 0 ? (
        <p className="text-sm text-muted">
          {pluralise(conflicts, "job")} overlap with something else the same person is doing. Both are kept.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {pending ? <p className="text-xs text-muted">Saving…</p> : null}

      {mode === "schedule" ? (
        <div className="card overflow-hidden">
          <div className="flex min-h-14 flex-col gap-2 border-b border-app-line px-4 py-2 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-4">
            {/* The day chooser as a ‹ day › navigator over the same days (spec 66 §3.2); only By the hour shows one day. */}
            <div className="flex items-center justify-center gap-1 md:justify-start">
              {view === "hours" && days.length > 1 ? (
                <>
                  <button
                    type="button"
                    aria-label="Previous day"
                    disabled={!prevDay}
                    onClick={() => prevDay && setChosenDay(prevDay)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-app-muted hover:bg-app-fill/60 disabled:opacity-40"
                  >
                    ‹
                  </button>
                  <p aria-live="polite" className="min-w-40 text-center text-base font-medium text-app-ink">
                    {dayLabel}
                  </p>
                  <button
                    type="button"
                    aria-label="Next day"
                    disabled={!nextDay}
                    onClick={() => nextDay && setChosenDay(nextDay)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-app-muted hover:bg-app-fill/60 disabled:opacity-40"
                  >
                    ›
                  </button>
                </>
              ) : view === "hours" && dayLabel ? (
                <p className="text-base font-medium text-app-ink">{dayLabel}</p>
              ) : null}
            </div>

            <div className="flex items-center gap-2 max-md:justify-between">
              {/* ?event= and ?who= (spec 56 §6.2): beside the switcher from md:, behind one Filters button on a phone (spec 68 A4). */}
              <div className="hidden items-center gap-2 md:flex">
                {eventSelect}
                {whoSelect}
              </div>
              <div className="md:hidden">
                <Popover
                  label={activeFilters > 0 ? `Filters, ${activeFilters} set` : "Filters"}
                  align="right"
                  buttonClassName="btn"
                  panelClassName="w-64 space-y-2"
                  trigger={<>Filters{activeFilters > 0 ? ` · ${activeFilters}` : ""}</>}
                >
                  {eventSelect}
                  {whoSelect}
                </Popover>
              </div>
              <div role="group" aria-label="View" className="inline-flex gap-0.5 rounded-full bg-app-fill p-1 max-md:flex-1 max-md:[&>*]:flex-1 max-md:[&>*]:text-center">
                {(["hours", "list"] as const).map(viewLink)}
              </div>
            </div>
          </div>
          {eventName ? (
            <p className="border-b border-app-line px-4 py-2 text-sm text-app-muted">
              Showing {eventName} &middot;{" "}
              <Link href={runSheetHref(here, { ...params, event: null })} replace className="underline">
                Show all
              </Link>
            </p>
          ) : null}
          {body}
        </div>
      ) : items.length === 0 ? (
        body
      ) : (
        <PeopleView
          items={items}
          options={options}
          linkStates={linkStates}
          timeZone={timeZone}
          highlight={filter}
          onOpen={(item) => setEditor({ item })}
        />
      )}

      <RunSheetItemEditor
        open={editor !== null}
        onClose={() => setEditor(null)}
        item={editor?.item ?? null}
        initialStartsAt={editor?.startsAt}
        allItems={items}
        options={options}
        contacts={contacts}
        helperGroups={groups}
        linkStates={linkStates}
        events={events}
        timeZone={timeZone}
        canAddPeople={canAddPeople}
        defaultEventId={mode === "schedule" && eventId ? eventId : undefined}
      />
    </div>
  );
}

function Who({ item }: { item: RunSheetItem }) {
  return item.assignees.length ? <>{item.assignees.map((a) => a.label).join(", ")}</> : <>Unassigned</>;
}

function ListView({
  items,
  timeZone,
  matches,
  menuFor,
  onOpen,
}: {
  items: RunSheetItem[];
  timeZone: string;
  matches: (i: RunSheetItem) => boolean;
  menuFor: (i: RunSheetItem) => { label: string; onSelect: () => void }[];
  onOpen: (i: RunSheetItem) => void;
}) {
  const shown = items.filter(matches);
  if (shown.length === 0) return <p className="px-4 py-6 text-sm text-app-muted">Nothing matches that filter.</p>;
  let lastDay = "";
  return (
    <ul className="divide-y divide-app-line">
      {shown.map((item) => {
        const d = dayKeyOf(item.starts_at, timeZone);
        const heading = d !== lastDay;
        lastDay = d;
        return (
          <li key={item.id}>
            {heading ? (
              <div className="border-b border-app-line bg-app-panel px-4 py-1.5 text-[13px] font-semibold text-app-muted">
                {new Date(`${d}T12:00:00Z`).toLocaleDateString("en-NZ", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                })}
              </div>
            ) : null}
            <div className="flex items-center gap-2 px-4 py-1.5">
              <button type="button" onClick={() => onOpen(item)} className="min-w-0 flex-1 text-left">
                <span className="text-sm tabular-nums text-muted">
                  {formatTime(item.starts_at, timeZone)} to {formatTime(item.ends_at, timeZone)}
                  {item.time_estimated ? " (estimated)" : ""}
                </span>
                <span className="block truncate">
                  {item.title}
                  {item.conflict ? <span className="ml-2 text-xs text-amber-700">Overlaps</span> : null}
                </span>
                <span className="block truncate text-xs text-muted">
                  <Who item={item} />
                </span>
              </button>
              <RowMenu label={`Actions for ${item.title}`} items={menuFor(item)} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Timeline({
  day,
  items,
  timeZone,
  matches,
  menuFor,
  onOpen,
  onCreate,
}: {
  day: string;
  items: RunSheetItem[];
  timeZone: string;
  matches: (i: RunSheetItem) => boolean;
  menuFor: (i: RunSheetItem) => { label: string; onSelect: () => void }[];
  onOpen: (i: RunSheetItem) => void;
  onCreate: (startsAtLocal: string) => void;
}) {
  const range = useMemo(() => {
    const fromItems = axisRange(items.map((i) => ({ id: i.id, startsAt: i.starts_at, endsAt: i.ends_at })));
    if (fromItems) return fromItems;
    const w = dayWindow(day, timeZone);
    return { startMs: w.startMs, endMs: w.startMs + 12 * 3_600_000 };
  }, [items, day, timeZone]);

  const lanes = useMemo(
    () => packLanes(items.map((i) => ({ id: i.id, startsAt: i.starts_at, endsAt: i.ends_at }))),
    [items],
  );

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const height = ((range.endMs - range.startMs) / 60_000) * PX_PER_MINUTE;
  const hours: number[] = [];
  for (let t = range.startMs; t < range.endMs; t += 3_600_000) hours.push(t);
  const y = (ms: number) => ((ms - range.startMs) / 60_000) * PX_PER_MINUTE;

  function tapEmpty(event: React.MouseEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const minutes = Math.round((event.clientY - rect.top) / PX_PER_MINUTE / 15) * 15;
    const ms = range.startMs + minutes * 60_000;
    onCreate(utcToZonedInput(new Date(ms).toISOString(), timeZone));
  }

  return (
    <div className="overflow-x-auto p-3">
      <div className="relative ml-14 min-w-[320px]" style={{ height }} onClick={tapEmpty}>
        {hours.map((t) => (
          <div
            key={t}
            className="pointer-events-none absolute left-0 right-0 border-t border-app-line"
            style={{ top: y(t) }}
          >
            <span className="absolute -left-14 -top-2 w-12 text-right text-xs tabular-nums text-app-muted">
              {formatTime(new Date(t), timeZone)}
            </span>
          </div>
        ))}

        {now !== null && now >= range.startMs && now <= range.endMs ? (
          <div className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-app-primary" style={{ top: y(now) }} />
        ) : null}

        {items.map((item) => {
          const place = lanes.get(item.id) ?? { lane: 0, lanes: 1, span: 1 };
          const top = y(Date.parse(item.starts_at));
          const h = Math.max(((Date.parse(item.ends_at) - Date.parse(item.starts_at)) / 60_000) * PX_PER_MINUTE, 28);
          const dim = !matches(item);
          return (
            <div
              key={item.id}
              className={`absolute overflow-hidden rounded-lg border border-l-[3px] border-l-app-primary bg-app-surface px-2 py-1 text-xs ${
                item.conflict ? "border-amber-500" : "border-app-line"
              } ${dim ? "opacity-30" : ""}`}
              style={{
                top,
                height: h,
                left: `${(place.lane / place.lanes) * 100}%`,
                width: `calc(${(place.span / place.lanes) * 100}% - 4px)`,
              }}
            >
              <div className="flex items-start gap-1">
                <button type="button" onClick={() => onOpen(item)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium">{item.title}</span>
                  <span className="block truncate tabular-nums text-muted">
                    {formatTime(item.starts_at, timeZone)} to {formatTime(item.ends_at, timeZone)}
                    {item.time_estimated ? " est." : ""}
                  </span>
                  {h > 60 ? (
                    <span className="block truncate text-muted">
                      <Who item={item} />
                    </span>
                  ) : null}
                </button>
                <RowMenu label={`Actions for ${item.title}`} items={menuFor(item)} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
