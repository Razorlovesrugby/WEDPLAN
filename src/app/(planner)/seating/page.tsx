import Link from "next/link";
import { redirect } from "next/navigation";
import { getEventIdsWithSeating } from "@/server/queries/seating";
import { getEvents, requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Seating plans" };

/**
 * Straight to the one event with a plan (or the only event), or a picker —
 * the same shape as /run-sheet. A seating plan belongs to one event.
 */
export default async function SeatingPickerPage() {
  const wedding = await requireWedding();
  const [allEvents, withTables] = await Promise.all([getEvents(wedding.id), getEventIdsWithSeating(wedding.id)]);
  // Spec 51: only events with a seating plan switched on are offered.
  const events = allEvents.filter((e) => e.has_seating);

  const planned = events.filter((e) => withTables.has(e.id));
  if (planned.length === 1) redirect(`/events/${planned[0]!.id}/seating`);
  if (planned.length === 0 && events.length === 1) redirect(`/events/${events[0]!.id}/seating`);

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Seating plans" description="Each event has its own plan — pick one." />

      {events.length === 0 ? (
        <p className="card p-8 text-center text-sm text-muted">
          No event has a seating plan switched on.{" "}
          <Link href="/events" className="underline">
            Turn it on for an event
          </Link>
          .
        </p>
      ) : (
        <ul className="card divide-y divide-line">
          {events.map((event) => (
            <li key={event.id}>
              <Link
                href={`/events/${event.id}/seating`}
                className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-paper"
              >
                <span>{event.name}</span>
                <span className="text-xs text-muted">{withTables.has(event.id) ? "Has a plan" : "Start a plan"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
