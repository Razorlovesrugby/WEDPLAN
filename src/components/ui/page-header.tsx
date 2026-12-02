import type { ReactNode } from "react";
import { PhoneTitle } from "@/components/shell/shell-frame";

/**
 * A planner page's header (spec 62 §5.2): the title in the serif at 32px with
 * an optional status chip, a 14px description under it, and the actions on
 * the right, vertically centred on the title. Below 1024px the actions wrap
 * under the description. A plain `div`, not a `header`: the print rules hide every `header`, and a
 * page's title should still print.
 */
export function PageHeader({
  title,
  description,
  status,
  actions,
  tabs,
  tabsAlign = "start",
}: {
  title: ReactNode;
  description?: ReactNode;
  /** A chip beside the title, e.g. a count or a state. */
  status?: ReactNode;
  actions?: ReactNode;
  /** The section's views or parts (`ViewSwitcher`, `UnderlineTabs`), shown under the title row. */
  tabs?: ReactNode;
  /** "end" right-aligns the tabs on their own row (the Tasks view switcher). */
  tabsAlign?: "start" | "end";
}) {
  return (
    <div className="mb-6">
      {typeof title === "string" ? <PhoneTitle title={title} /> : null}
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 id="page-title" className="font-app-title text-[30px] font-normal leading-9 tracking-[-0.01em] text-app-ink md:text-[32px] md:leading-10">
            {title}
          </h1>
          {status}
        </div>
        {description ? <p className="mt-0.5 text-sm text-app-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
    {tabs ? <div className={`mt-4 [&>nav]:mb-0 ${tabsAlign === "end" ? "flex justify-end" : ""}`}>{tabs}</div> : null}
    </div>
  );
}
