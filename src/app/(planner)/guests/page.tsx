import { getDietaryNeeds } from "@/server/queries/dietary";
import Link from "next/link";
import { EventSummary } from "@/components/guests/event-summary";
import { FilterBar } from "@/components/guests/filter-bar";
import { GuestsTable } from "@/components/guests/guests-table";
import { UnderlineTabs } from "@/components/ui/sliding-tabs";
import { GUESTS_TABS } from "@/lib/nav-tabs";
import { countActiveFilters, guestFiltersToQuery, parseGuestFilters } from "@/lib/filters";
import { formatDate } from "@/lib/format";
import { eventReplyCounts, summariseHouseholds } from "@/lib/guest-table";
import { listAllGuests, listGuests, listHouseholds } from "@/server/queries/guests";
import { listInvitationIds } from "@/server/queries/invitations";
import { listInvites } from "@/server/queries/invites";
import { listSaveTheDateOpens } from "@/server/queries/save-the-date";
import { PageHeader } from "@/components/ui/page-header";
import { ButtonGroup } from "@/components/ui/button";
import { InspectorPortal } from "@/components/shell/inspector";
import { CapacityControl } from "@/components/rank/capacity-control";
import { CutLinePicker } from "@/components/settings/cut-line-picker";
import { ranksNeedRebalance } from "@/server/actions/rank";
import {
  getCollaborators,
  getCutLines,
  getEvents,
  getTags,
  getViewerKind,
  getWeddingStats,
  requireWedding,
} from "@/server/queries/wedding";

export const metadata = { title: "Guests" };

export default async function GuestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseGuestFilters(params);
  const query = guestFiltersToQuery(filters);
  const wedding = await requireWedding();

  const [guests, everyone, tags, allEvents, households, cutLines, collaborators, invites, invitationIds, saveTheDateOpens, dietaryNeeds] =
    await Promise.all([
    listGuests(wedding.id, filters),
    // The same cached read as the line above: the reply bars and household
    // rows describe the whole wedding while the table is filtered (spec 47).
    listAllGuests(wedding.id),
    getTags(wedding.id),
    getEvents(wedding.id),
    listHouseholds(wedding.id),
    getCutLines(wedding.id),
    getCollaborators(wedding.id),
    listInvites(wedding.id),
    listInvitationIds(wedding.id),
    listSaveTheDateOpens(wedding.id),
    getDietaryNeeds(wedding.id),
  ]);

  // The gear (spec 63 §3.1) holds Ranking's cut lines and capacity; Ranking is the couple's.
  const isCouple = (await getViewerKind()) !== "planner";
  const showSettings = isCouple && params.panel === "settings";
  const [stats, rebalanceOffered] = showSettings
    ? await Promise.all([getWeddingStats(wedding.id), ranksNeedRebalance()])
    : [null, false];
  const keep = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key !== "panel" && typeof value === "string") keep.set(key, value);
  }
  const listHref = keep.toString() ? `/guests?${keep.toString()}` : "/guests";
  keep.set("panel", "settings");
  const settingsHref = `/guests?${keep.toString()}`;

  // Spec 51: events that don't ask for replies have no RSVP column, count or filter.
  const events = allEvents.filter((event) => event.asks_rsvp && event.guest_facing);
  const replyCounts = Object.fromEntries(
    events.map((event) => [event.id, eventReplyCounts(event.id, invites, everyone)]),
  );
  const householdSummaries = summariseHouseholds(
    everyone,
    events.map((event) => event.id),
    invites,
  );

  return (
    <div className="space-y-5">
      <PageHeader tabs={<UnderlineTabs tabs={GUESTS_TABS} />} title="Guest list" description="Manage your guests and track RSVPs" actions={<>{/* Phone (spec 48): the exports and import behind ⋯, and Add as a round + — the iOS navigation-bar pattern. */}
        <div className="flex items-center gap-1 md:hidden">
          <details className="relative">
            <summary
              aria-label="More guest actions"
              className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full text-xl text-accent active:bg-line/50 [&::-webkit-details-marker]:hidden"
            >
              <span aria-hidden>⋯</span>
            </summary>
            <div className="absolute right-0 z-40 mt-1 w-56 overflow-hidden rounded-xl border border-line bg-white text-[15px] shadow-lg">
              <a href={`/api/export/guests${query}`} className="block border-b border-line/70 px-4 py-3 active:bg-line/40">
                Export guests
              </a>
              <a href={`/api/export/catering${query}`} className="block border-b border-line/70 px-4 py-3 active:bg-line/40">
                Catering numbers
              </a>
              <Link href="/guests/import" className="block px-4 py-3 active:bg-line/40">
                Import CSV
              </Link>
            </div>
          </details>
          <Link
            href="/households/new"
            aria-label="Add household"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-2xl leading-none text-white shadow-sm active:opacity-80"
          >
            <span aria-hidden>+</span>
          </Link>
        </div>
        <div className="hidden flex-wrap items-center gap-3 md:flex">
          {isCouple ? (
            <Link
              href={settingsHref}
              aria-label="Guest list settings"
              title="Guest list settings"
              className="btn !h-10 !w-10 !p-0"
            >
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
                <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-1.5 1.6 1.2-2 3.5-1.9-.8a7 7 0 0 1-2 1.2L14.8 21h-4l-.3-2.2a7 7 0 0 1-2-1.2l-1.9.8-2-3.5 1.6-1.2a7 7 0 0 1 0-2.4L4.6 9.9l2-3.5 1.9.8a7 7 0 0 1 2-1.2L10.8 3h4l.3 2.2a7 7 0 0 1 2 1.2l1.9-.8 2 3.5-1.6 1.2a7 7 0 0 1 0 2.4Z" />
              </svg>
            </Link>
          ) : null}
          <ButtonGroup>
            <Link href="/guests/import" className="btn">
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
                <path d="M12 16V5m0 0-4 4m4-4 4 4M5 20h14" />
              </svg>
              Import guest list
            </Link>
            <Link href="/households/new" className="btn btn-primary">
              + Add household
            </Link>
          </ButtonGroup>
        </div></>} />

      {showSettings ? (
        // In the side panel (spec 44); ?panel=settings is the address. The same controls, with the same actions, as Ranking.
        <InspectorPortal inspectKey="panel:settings" title="Guest list settings" closeHref={listHref}>
          <CapacityControl
            capacity={wedding.capacity}
            aboveCutSeats={stats?.above_cut_seats ?? 0}
            rebalanceOffered={rebalanceOffered}
          />
          <CutLinePicker households={households} cutLines={cutLines} />
        </InspectorPortal>
      ) : null}

      <EventSummary events={events} counts={replyCounts} />

      {/* The phone keeps spec 48's folded filter bar; from md: up the table carries the toolbar (spec 63 §3.3). */}
      <div className="md:hidden">
        <FilterBar
          tags={tags}
          events={events}
          cutLines={cutLines}
          collaborators={collaborators}
          activeCount={countActiveFilters(filters)}
        />
      </div>

      <GuestsTable
        dietaryNeeds={dietaryNeeds}
        guests={guests}
        tags={tags}
        events={events}
        households={households}
        collaborators={collaborators}
        invites={invites}
        weddingSlug={wedding.slug}
        saveTheDateOpens={saveTheDateOpens}
        invitationIds={invitationIds}
        householdSummaries={householdSummaries}
        weddingName={wedding.name}
        dateLabel={
          wedding.wedding_date ? formatDate(wedding.wedding_date, wedding.timezone) : "date to be confirmed"
        }
        filterData={{ cutLines, activeCount: countActiveFilters(filters), exportQuery: query }}
      />
    </div>
  );
}
