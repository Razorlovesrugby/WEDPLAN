import Link from "next/link";
import { Suspense } from "react";
import { AccountMenu } from "@/components/shell/account-menu";
import { AccountRow } from "@/components/shell/account-row";
import { CommandPalette, PaletteButton } from "@/components/shell/command-palette";
import { ShellFrame } from "@/components/shell/shell-frame";
import { Sidebar } from "@/components/shell/sidebar";
import { todayInZone } from "@/lib/timezone";
import { TabBar } from "@/components/shell/tab-bar";
import { getCurrentWedding, getSessionUser, getViewerKind } from "@/server/queries/wedding";
import { daysUntil, formatDate } from "@/lib/format";
import { CurrencyProvider } from "@/components/currency-context";
import { getInboxNeedsYouCount } from "@/server/queries/inbox";

/**
 * The app shell (spec 41): a grouped sidebar from `md:` up, a tab bar below
 * it, and a slim header with the wedding and an account menu. Every place in
 * either comes from `src/lib/nav-groups.ts`.
 */
export default async function PlannerLayout({ children }: { children: React.ReactNode }) {
  const [user, wedding, viewer] = await Promise.all([getSessionUser(), getCurrentWedding(), getViewerKind()]);
  const countdown = daysUntil(wedding?.wedding_date);
  const navViewer = viewer === "planner" ? "planner" : "couple";
  // The Inbox badge (spec 43 Q5): only what needs the couple. A planner has no Inbox.
  const inboxCount = wedding && navViewer === "couple" ? await getInboxNeedsYouCount(wedding.id) : 0;
  const badges = { "/inbox": inboxCount };

  return (
    <ShellFrame
      sidebar={
        <Sidebar
          viewer={navViewer}
          badges={badges}
          search={<PaletteButton iconOnly />}
          wedding={
            <>
              <Link href="/" className="block truncate text-base font-medium text-app-ink">
                {wedding?.name ?? "Wedding"}
              </Link>
              {countdown !== null && countdown >= 0 ? (
                <p className="text-xs text-app-muted">
                  {wedding?.wedding_date ? `${formatDate(wedding.wedding_date, wedding.timezone)} · ` : null}
                  {countdown === 1 ? "1 day to go" : `${countdown} days to go`}
                </p>
              ) : null}
            </>
          }
          account={<AccountRow email={user?.email ?? null} canOpenSettings={navViewer === "couple"} />}
        />
      }
      canOpenSettings={navViewer === "couple"}
    >
      {/* Pinned on a phone like an iOS navigation bar, and clear of the status
          bar when installed to the home screen (black-translucent runs the page under it). */}
      <header
        className="sticky top-0 z-20 border-b border-app-line bg-app-surface/90 backdrop-blur-xl backdrop-saturate-150 md:hidden"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 md:flex-wrap md:items-baseline md:py-3">
          {/* On a phone: name over countdown, one line each, never wrapping under the buttons (spec 48). */}
          <div className="flex min-w-0 flex-col md:flex-row md:items-baseline md:gap-3">
            <Link href="/" className="truncate font-app-title text-xl leading-tight text-app-ink">
              {wedding?.name ?? "Wedding"}
            </Link>
            {wedding?.wedding_date ? (
              <span className="truncate text-xs text-app-muted">
                {formatDate(wedding.wedding_date, wedding.timezone)}
                {countdown !== null && countdown >= 0 ? ` · ${countdown} days` : null}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center md:gap-1">
            <PaletteButton />
            <AccountMenu email={user?.email ?? null} canOpenSettings={navViewer === "couple"} />
          </div>
        </div>
      </header>

      {/* Bottom padding below md: so the fixed tab bar never covers the end of a page. */}
      <main className="mx-auto max-w-6xl px-4 py-5 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:px-6 md:py-6 md:pb-6 md:group-data-[full-bleed]/panel:max-w-none md:group-data-[full-bleed]/panel:p-0">
        <CurrencyProvider currency={wedding?.currency ?? "NZD"}>{children}</CurrencyProvider>
      </main>

      {/* useSearchParams needs a Suspense boundary. */}
      <CommandPalette viewer={navViewer} />

      <Suspense fallback={null}>
        <TabBar viewer={navViewer} badges={badges} liveDay={Boolean(wedding?.wedding_date && wedding.wedding_date === todayInZone(wedding.timezone))} />
      </Suspense>
    </ShellFrame>
  );
}
