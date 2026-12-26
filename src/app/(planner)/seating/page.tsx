import Link from "next/link";
import { redirect } from "next/navigation";
import { getEvents, requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Seating" };

/** Straight to the main event's plan (spec 75 §4.1), or the first event with seating on. */
export default async function SeatingPage() {
  const wedding = await requireWedding();
  const events = (await getEvents(wedding.id)).filter((e) => e.has_seating);
  const first = events.find((e) => e.is_main) ?? events[0];
  if (first) redirect(`/events/${first.id}/seating`);

  return (
    <div className="max-w-2xl">
      <PageHeader title="Seating" />
      <p className="card p-8 text-center text-sm text-muted">
        No event has a seating plan switched on.{" "}
        <Link href="/events" className="underline">
          Turn it on for an event
        </Link>{" "}
        under Edit → What this event needs.
      </p>
    </div>
  );
}
