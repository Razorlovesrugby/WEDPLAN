/**
 * Which of a section's tabs the current path lights. The most specific match
 * wins, so `/invitations/save-the-date` lights its own tab and not
 * `/invitations` as well. Shared by `SubTabs`, `ViewSwitcher` and
 * `UnderlineTabs`.
 */
export type TabLike = { href: string; matchPrefixes?: readonly string[] };

export function activeTabHref(tabs: readonly TabLike[], pathname: string): string | undefined {
  return tabs
    .flatMap((tab) =>
      [tab.href, ...(tab.matchPrefixes ?? [])]
        .filter((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
        .map((prefix) => ({ href: tab.href, length: prefix.length })),
    )
    .sort((a, b) => b.length - a.length)[0]?.href;
}
