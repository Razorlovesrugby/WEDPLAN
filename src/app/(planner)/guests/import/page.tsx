import Link from "next/link";
import { ImportWizard } from "@/components/guests/import-wizard";
import { requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Import guests" };

export default async function ImportPage() {
  // Not used directly — called so the page redirects to /setup like every
  // other planner screen when no wedding is attached, rather than rendering
  // an import form that could not possibly work.
  await requireWedding();

  return (
    <div className="space-y-5">
      <PageHeader title="Import guests" description="Bring in a list from a spreadsheet." actions={<><Link href="/guests" className="btn">
          Back to guests
        </Link></>} />

      <ImportWizard />
    </div>
  );
}
