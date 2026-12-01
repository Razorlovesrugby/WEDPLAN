import Link from "next/link";
import { HouseholdForm } from "@/components/guests/household-form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "New household" };

export default function NewHouseholdPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <nav className="text-sm text-muted">
        <Link href="/guests" className="hover:underline">
          Guests
        </Link>
      </nav>
      <PageHeader title="Add a household" description="Households are the invite unit; the people inside are the headcount. Create the household
        first, then add whoever lives there." />
      <HouseholdForm />
    </div>
  );
}
