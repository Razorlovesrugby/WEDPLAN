import type { ReactNode } from "react";
import { requireCouple } from "@/server/queries/wedding";
import { getRegistrySettings } from "@/server/queries/registry";
import { absoluteUrl } from "@/lib/env";
import { UnderlineTabs } from "@/components/ui/sliding-tabs";
import { REGISTRY_TABS } from "@/lib/nav-tabs";
import { RegistryLinkBar } from "@/components/registry/link-bar";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Registry" };

/**
 * `/gifts` — the registry's planner screens (spec 36 §5). The route is `/gifts`
 * and the nav label is "Registry" because `/registry/<slug>` is the PUBLIC page
 * and the public-path list matches whole segments by prefix: a planner screen at
 * `/registry` would have been publicly reachable.
 */
export default async function GiftsLayout({ children }: { children: ReactNode }) {
  const wedding = await requireCouple();
  const settings = await getRegistrySettings(wedding.id);

  return (
    <div className="space-y-4">
      <PageHeader tabs={<UnderlineTabs tabs={REGISTRY_TABS} />} title="Registry" description={<>Things you&rsquo;d love, each a link to a shop. Send one address to anyone &mdash; a
          guest, or a friend who can&rsquo;t make it. When someone says they&rsquo;ll buy
          something it comes off the list, and only you see who and what they wrote.</>} />

      <RegistryLinkBar
        url={absoluteUrl(`/registry/${wedding.slug}`)}
        previewHref={`/registry/${wedding.slug}?preview=1`}
        enabled={settings.enabled}
        open={settings.open}
      />
      {children}
    </div>
  );
}
