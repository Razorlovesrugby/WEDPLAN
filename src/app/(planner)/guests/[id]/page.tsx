import Link from "next/link";
import { notFound } from "next/navigation";
import { GuestForm } from "@/components/guests/guest-form";
import { HouseholdPicker } from "@/components/guests/household-picker";
import { TasksOnTheDay } from "@/components/day-link/tasks-on-the-day";
import { AnswerList } from "@/components/questions/answer-list";
import { GuestDietaryNeeds } from "@/components/guest-dietary-needs";
import { getDietaryNeeds } from "@/server/queries/dietary";
import { getGuest, listHouseholds } from "@/server/queries/guests";
import { moveGuest } from "@/server/actions/guests";
import { getGuestAnswers } from "@/server/queries/questions";
import { getCollaborators, getEvents, requireWedding } from "@/server/queries/wedding";
import { formatRelative, guestName } from "@/lib/format";
import type { RsvpStatus } from "@/lib/types/database";
import { PageHeader } from "@/components/ui/page-header";
import { BreadcrumbTitle } from "@/components/shell/shell-frame";

/** Spec 41 §4.6: the most specific part first, so the tab says which guest. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const wedding = await requireWedding();
  const guest = await getGuest(wedding.id, id);
  return { title: guest ? `${guestName(guest)} · Guests` : "Guest" };
}

export default async function GuestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const wedding = await requireWedding();
  const [guest, events, answers, households, collaborators, needsByGuest] = await Promise.all([
    getGuest(wedding.id, id),
    getEvents(wedding.id),
    getGuestAnswers(wedding.id, id),
    listHouseholds(wedding.id),
    getCollaborators(wedding.id),
    getDietaryNeeds(wedding.id),
  ]);

  if (!guest) notFound();

  const household = guest.households;
  const rsvps = new Map(
    (guest.rsvps ?? []).map((r) => [r.event_id, r as { status: RsvpStatus; responded_at: string | null }]),
  );

  return (
    <div className="space-y-5">
      <nav className="text-sm text-muted">
        <Link href="/guests" className="hover:underline">
          Guests
        </Link>
        {household ? (
          <>
            {" / "}
            <Link href={`/households/${household.id}`} className="hover:underline">
              {household.display_name}
            </Link>
          </>
        ) : null}
      </nav>

      <BreadcrumbTitle title={guestName(guest)} />
      <PageHeader title={guestName(guest)} actions={<><span className="text-sm text-muted">
          {household ? <>In {household.display_name}. </> : null}
          <HouseholdPicker
            households={households}
            excludeIds={household ? [household.id] : []}
            label="Move to a different household…"
            move={moveGuest.bind(null, guest.id)}
          />
        </span></>} />

      <div className="grid gap-5 lg:grid-cols-[2fr,1fr]">
        <div className="space-y-5">
          <GuestForm guest={guest} householdId={guest.household_id} collaborators={collaborators} />
          <section className="card p-4" aria-label="Dietary needs">
            <GuestDietaryNeeds guestId={guest.id} initial={needsByGuest[guest.id] ?? []} />
            <p className="mt-2 text-xs text-muted">
              Tags are what the seating plan, the caterer&rsquo;s list and the day links use. The note under Dietary requirements is kept exactly as written and shown beside them.
            </p>
          </section>
        </div>

        <div className="space-y-5">
          <aside className="card h-fit p-4">
            <h2 className="text-sm font-medium uppercase tracking-wide text-muted">RSVP history</h2>
            {events.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No events yet.</p>
            ) : (
              <dl className="mt-3 space-y-2 text-sm">
                {events.map((event) => {
                  const rsvp = rsvps.get(event.id);
                  return (
                    <div key={event.id} className="flex items-baseline justify-between gap-3">
                      <dt>{event.name}</dt>
                      <dd className="text-right">
                        <span
                          className={
                            rsvp?.status === "yes"
                              ? "text-tierA"
                              : rsvp?.status === "no"
                                ? "text-muted"
                                : rsvp?.status === "maybe"
                                  ? "text-tierB"
                                  : "text-muted"
                          }
                        >
                          {rsvp ? rsvp.status : "not invited"}
                        </span>
                        {rsvp?.responded_at ? (
                          <span className="block text-xs text-muted">
                            {formatRelative(rsvp.responded_at)}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </aside>

          <aside className="card h-fit p-4">
            <h2 className="text-sm font-medium uppercase tracking-wide text-muted">Answers</h2>
            <div className="mt-3">
              <AnswerList answers={answers} empty="No questions answered yet." />
            </div>
          </aside>
        </div>
        <TasksOnTheDay weddingId={wedding.id} assignee={{ type: "guest", id }} timeZone={wedding.timezone} />
      </div>
    </div>
  );
}
