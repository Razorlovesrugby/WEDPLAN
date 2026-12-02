import {
  getBudgetSummary,
  getUpcomingPayments,
  getGuestCounts,
  listBudgetCategories,
  listBudgetCategoryTotals,
  listBudgetItems,
  listConsumptionComponents,
} from "@/server/queries/budget";
import { getBudgetItemLinksForItems, noBudgetItemLinks } from "@/server/queries/budget-links";
import { getAllItems, getAllSections, getLists } from "@/server/queries/lists";
import { getEvents, requireWedding } from "@/server/queries/wedding";
import { BudgetHeader } from "@/components/budget/budget-header";
import { CategoryHeader } from "@/components/budget/category-header";
import { NewCategoryForm } from "@/components/budget/new-category-form";
import { AddBudgetItemForm } from "@/components/budget/add-budget-item-form";
import { BudgetItemRow } from "@/components/budget/budget-item-row";
import { listVendors } from "@/server/queries/vendors";
import { countGuestsLeftOut } from "@/server/queries/guests";
import { leftOutNote } from "@/lib/unable-to-attend";
import { PaymentCalendar } from "@/components/budget/payment-calendar";
import { formatMoney, pluralise } from "@/lib/format";
import { sectionAllocation } from "@/lib/budget";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Budget" };

export default async function BudgetPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  const { item: openItemId } = await searchParams;
  const wedding = await requireWedding();
  const [categories, categoryTotals, items, components, payments, summary, events, lists, sections, allTasks, vendors, leftOut] = await Promise.all([
    listBudgetCategories(wedding.id),
    listBudgetCategoryTotals(wedding.id),
    listBudgetItems(wedding.id),
    listConsumptionComponents(wedding.id),
    getUpcomingPayments(wedding.id),
    getBudgetSummary(wedding.id),
    getEvents(wedding.id),
    getLists(wedding.id),
    getAllSections(wedding.id),
    getAllItems(wedding.id),
    listVendors(wedding.id),
    countGuestsLeftOut(wedding.id),
  ]);

  // Guest counts, one lookup per distinct event scope actually used by an
  // item (plus the whole-wedding "no event" scope) — not one per item.
  const eventIds = [...new Set(items.map((i) => i.event_id).filter((id): id is string => id !== null))];

  // Both need `items` first, but neither needs the other — so they go out as
  // one concurrent batch rather than two sequential `await`s.
  const [countsEntries, linksByItem] = await Promise.all([
    Promise.all(
      [null, ...eventIds].map(async (eventId) => [eventId, await getGuestCounts(wedding.id, eventId)] as const),
    ),
    getBudgetItemLinksForItems(
      wedding.id,
      items.map((i) => i.id),
    ),
  ]);
  const countsByScope = new Map(countsEntries);

  const componentsByItem = new Map<string, typeof components>();
  for (const c of components) {
    const list = componentsByItem.get(c.budget_item_id) ?? [];
    list.push(c);
    componentsByItem.set(c.budget_item_id, list);
  }
  const paymentsByItem = new Map<string, typeof payments>();
  for (const p of payments) {
    const list = paymentsByItem.get(p.budget_item_id) ?? [];
    list.push(p);
    paymentsByItem.set(p.budget_item_id, list);
  }
  const totalsByCategory = new Map(categoryTotals.map((t) => [t.category_id, t]));
  const itemsByCategory = new Map<string, typeof items>();
  for (const item of items) {
    const list = itemsByCategory.get(item.category_id) ?? [];
    list.push(item);
    itemsByCategory.set(item.category_id, list);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Budget" description="What you plan to spend, what is committed and what is paid." actions={<><NewCategoryForm /></>} />

      {summary ? (
        <BudgetHeader
          summary={summary}
          suggestableCategoryCount={categories.filter((c) => c.allocation_pct === null).length}
        />
      ) : null}

      {summary ? (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <SummaryFigure label="Estimated" value={formatMoney(summary.total_estimated, wedding.currency)} />
          <SummaryFigure label="Quoted" value={formatMoney(summary.total_quoted, wedding.currency)} />
          <SummaryFigure label="Contracted" value={formatMoney(summary.total_contracted, wedding.currency)} />
          <SummaryFigure label="Paid" value={formatMoney(summary.total_paid, wedding.currency)} tone="good" />
          <SummaryFigure
            label="Outstanding"
            value={formatMoney(summary.total_outstanding, wedding.currency)}
            tone={summary.total_outstanding > 0 ? "warn" : "good"}
          />
        </section>
      ) : null}

      {summary && (summary.per_head_adult !== null || summary.per_head_seat !== null) ? (
        <p className="text-sm text-muted">
          Per head, from every per-unit and consumption line:{" "}
          {summary.per_head_adult !== null ? <strong>{formatMoney(summary.per_head_adult, wedding.currency)}/adult</strong> : null}
          {summary.per_head_adult !== null && summary.per_head_seat !== null ? " · " : null}
          {summary.per_head_seat !== null ? <strong>{formatMoney(summary.per_head_seat, wedding.currency)}/seat</strong> : null}
          {/* Spec 29 §4.6: these figures follow the headcount, which leaves out
              a guest who has said they can't come. Say so beside them. */}
          {leftOutNote(leftOut) ? <span className="ml-2 text-xs">{leftOutNote(leftOut)}</span> : null}
        </p>
      ) : null}

      {categories.length === 0 ? (
        <p className="card p-8 text-center text-sm text-muted">No categories yet — add the first one above.</p>
      ) : (
        <div className="space-y-6">
          {categories.map((category) => {
            const categoryItems = itemsByCategory.get(category.id) ?? [];
            const totals = totalsByCategory.get(category.id);
            const categoryAllocatedAmount = totals?.allocated_amount ?? null;
            // Spec 20: the section's own percentage total, computed here
            // once from rows this page already holds — no view column, no
            // second query (spec 20 §3, §11 decision 3).
            const section = sectionAllocation(
              categoryItems.map((i) => ({ allocationPct: i.allocation_pct })),
              categoryAllocatedAmount,
            );
            return (
              <section key={category.id} className="card p-4">
                <CategoryHeader
                  category={category}
                  totals={totals}
                  lines={categoryItems}
                  hasTotalBudget={summary?.total_budget !== null && summary?.total_budget !== undefined}
                />
                {categoryItems.length === 0 ? (
                  <p className="py-2 text-sm text-muted">No items yet.</p>
                ) : (
                  <div>
                    {categoryItems.map((item) => (
                      <BudgetItemRow
                        vendors={vendors}
                        key={item.id}
                        item={item}
                        categoryName={category.name}
                        categoryAllocatedAmount={categoryAllocatedAmount}
                        siblingAllocationPct={
                          Math.round((section.allocatedPct - (item.allocation_pct ?? 0)) * 100) / 100
                        }
                        events={events}
                        components={componentsByItem.get(item.id) ?? []}
                        payments={paymentsByItem.get(item.id) ?? []}
                        lists={lists}
                        sections={sections}
                        allTasks={allTasks}
                        links={linksByItem.get(item.id) ?? noBudgetItemLinks()}
                        timezone={wedding.timezone}
                        counts={countsByScope.get(item.event_id) ?? { adult: 0, child: 0, seat: 0 }}
                        autoOpenLinks={item.id === openItemId}
                      />
                    ))}
                  </div>
                )}
                <div className="mt-3">
                  <AddBudgetItemForm
                    vendors={vendors}
                    categoryId={category.id}
                    categoryName={category.name}
                    categoryAllocatedAmount={categoryAllocatedAmount}
                    siblingAllocationPct={section.allocatedPct}
                    events={events}
                  />
                </div>
              </section>
            );
          })}
        </div>
      )}

      <section className="card p-4">
        <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted">
          Payments · {pluralise(payments.filter((p) => !p.paid_at && p.due_date).length, "upcoming")}
        </h2>
        <PaymentCalendar payments={payments} timezone={wedding.timezone} currency={wedding.currency} />
      </section>
    </div>
  );
}

function SummaryFigure({ label, value, tone }: { label: string; value: string; tone?: "warn" | "good" }) {
  const toneClass = tone === "warn" ? "text-tierB" : tone === "good" ? "text-tierA" : "text-ink";
  return (
    <div className="card p-4">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className={`mt-1 font-serif text-2xl tabular-nums ${toneClass}`}>{value}</div>
    </div>
  );
}
