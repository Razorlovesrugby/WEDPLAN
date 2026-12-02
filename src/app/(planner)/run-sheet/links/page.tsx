import { DayLinksScreen } from "@/components/day-link/day-links-screen";
import { UnderlineTabs } from "@/components/ui/sliding-tabs";
import { RUN_SHEET_TABS } from "@/lib/nav-tabs";
import { getDayLinksOverview } from "@/server/queries/day-links";
import { requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Day links" };

export default async function DayLinksPage() {
  const wedding = await requireWedding();
  const overview = await getDayLinksOverview(wedding.id);

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader tabs={<UnderlineTabs tabs={RUN_SHEET_TABS} />} title="Run sheet" description="Plan your wedding day schedule" />
      <p className="text-sm text-muted">
        Everyone you&rsquo;ve given a job to who has no login gets their own link: their jobs, a Start and Done button
        for each, and a way to ask for help. Times are the venue&rsquo;s ({wedding.timezone}).
      </p>
      <DayLinksScreen overview={overview} timeZone={wedding.timezone} />
    </div>
  );
}
