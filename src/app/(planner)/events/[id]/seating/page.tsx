import Link from "next/link";
import { notFound } from "next/navigation";
import { SeatingScreen } from "@/components/seating/seating-screen";
import { parseColourBy } from "@/lib/seating/colour";
import { signPath } from "@/lib/supabase/storage";
import { getSeatingDayActivity, getSeatingPlan, listSeatingSnapshots, listShareLinks } from "@/server/queries/seating";
import { getCollaborators, getEvents, requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";
import { BreadcrumbTitle } from "@/components/shell/shell-frame";

export const metadata = { title: "Seating" };

export default async function EventSeatingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ colour?: string; layout?: string; space?: string }>;
}) {
  const { id } = await params;
  const { colour, layout, space } = await searchParams;
  const wedding = await requireWedding();
  const events = await getEvents(wedding.id);
  const event = events.find((e) => e.id === id);
  if (!event) notFound();

  if (!event.has_seating) {
    return (
      <div className="max-w-2xl space-y-4">
        <nav className="text-sm text-muted">
          <Link href="/events" className="hover:underline">
            Events
          </Link>
        </nav>
        <PageHeader title={<>{event.name} — seating</>} />
        <p className="card p-6 text-sm">
          Seating is off for this event.{" "}
          <Link href="/events" className="underline">
            Turn it on
          </Link>{" "}
          under Edit → What this event needs. Any plan you made before is kept.
        </p>
      </div>
    );
  }

  const data = await getSeatingPlan(wedding.id, id, layout, space);
  const [snapshots, collaborators, dayActivity, shareLinks] = await Promise.all([
    listSeatingSnapshots(wedding.id, id, data.layoutId),
    getCollaborators(wedding.id),
    getSeatingDayActivity(wedding.id),
    listShareLinks(wedding.id, id),
  ]);
  // Signed here, not in the query: the print page and the CSV share the query and never draw the image.
  const backgroundUrl = data.plan?.background_path ? await signPath(data.plan.background_path) : null;

  return (
    <div className="space-y-4">
      <nav className="text-sm text-muted">
        <Link href="/seating" className="hover:underline">
          Seating plans
        </Link>
      </nav>

      <BreadcrumbTitle title={event.name} />
      <PageHeader
        title="Seating"
        status={<span className="rounded-full bg-app-fill px-3 py-1 text-sm text-app-ink">{event.name}</span>}
        description="Design your reception layout with tables and seating arrangements"
        actions={<span className="text-sm text-app-muted">{event.venue ?? "No venue set"}</span>}
      />

      <SeatingScreen
        eventId={id}
        eventName={event.name}
        shareLinks={shareLinks}
        timeZone={wedding.timezone}
        data={{ ...data, backgroundUrl }}
        snapshots={snapshots}
        dayActivity={dayActivity}
        collaborators={collaborators.map((c) => ({ user_id: c.user_id, display_name: c.display_name, role: c.role }))}
        initialColourBy={parseColourBy(colour ?? data.plan?.colour_by)}
      />
    </div>
  );
}
