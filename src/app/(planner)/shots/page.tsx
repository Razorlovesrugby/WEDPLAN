import { ShotsScreen } from "@/components/shots/shots-screen";
import { getShotList } from "@/server/queries/shots";
import { requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Shot list" };

export default async function ShotsPage() {
  const wedding = await requireWedding();
  const data = await getShotList(wedding.id);
  return (
    <div className="space-y-4">
      <PageHeader title="Shot list" description="The photos you want, grouped by part of the day." />
      <ShotsScreen data={data} timeZone={wedding.timezone} />
    </div>
  );
}
