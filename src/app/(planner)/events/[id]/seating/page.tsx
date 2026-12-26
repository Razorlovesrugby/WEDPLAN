import Link from "next/link";
import { notFound } from "next/navigation";
import { SeatingScreen } from "@/components/seating/seating-screen";
import { getSeatPlan } from "@/server/queries/seating";
import { getEvents, requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";
import { BreadcrumbTitle } from "@/components/shell/shell-frame";

export const metadata = { title: "Seating" };

export default async function EventSeatingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const wedding = await requireWedding();
  const events = await getEvents(wedding.id);
  const event = events.find((e) => e.id === id);
  if (!event) notFound();

  if (!event.has_seating) {
    return (
      <div className="max-w-2xl">
        <BreadcrumbTitle title={event.name} />
        <PageHeader title="Seating" />
        <p className="card p-6 text-sm">
          Seating is off for {event.name}.{" "}
          <Link href="/events" className="underline">
            Turn it on
          </Link>{" "}
          under Edit → What this event needs.
        </p>
      </div>
    );
  }

  const plan = await getSeatPlan(wedding.id, id);
  const options = events.filter((e) => e.has_seating).map((e) => ({ id: e.id, name: e.name }));

  return (
    <div>
      <BreadcrumbTitle title={event.name} />
      <PageHeader title="Seating" description={`${event.name}: tap a guest, then a chair.`} />
      <SeatingScreen key={id} eventId={id} events={options} initial={plan} />
    </div>
  );
}
