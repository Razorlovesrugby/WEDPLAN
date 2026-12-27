import Link from "next/link";
import { SeatingScreen } from "@/components/seating/seating-screen";
import { FullBleed } from "@/components/shell/shell-frame";
import { PageHeader } from "@/components/ui/page-header";
import { getSeating } from "@/server/queries/seating";
import { getEvents, requireWedding } from "@/server/queries/wedding";

export const metadata = { title: "Seating" };

/** One plan (spec 75 §3.1): the main event if it has seating, else the first event that does. */
export default async function SeatingPage() {
  const wedding = await requireWedding();
  const events = (await getEvents(wedding.id)).filter((e) => e.has_seating);
  const event = events.find((e) => e.is_main) ?? events[0];

  if (!event) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Seating" />
        <p className="card p-8 text-center text-sm text-app-muted">
          No event has a seating plan switched on. Turn on &ldquo;Seating plan&rdquo; for your reception in{" "}
          <Link href="/events" className="underline">
            Events
          </Link>
          .
        </p>
      </div>
    );
  }

  const data = await getSeating(wedding.id, event.id, event.asks_rsvp);
  return (
    <>
      <FullBleed />
      <SeatingScreen key={event.id} eventId={event.id} eventName={event.name} initial={data} />
    </>
  );
}
