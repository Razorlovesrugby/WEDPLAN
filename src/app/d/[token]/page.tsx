import type { Metadata, Viewport } from "next";
import { serverEnv } from "@/lib/env";
import { loadMyDay } from "@/server/day-links/my-day";
import { resolveDayLink } from "@/server/day-links/resolve";
import { Badge } from "@/components/day-link/icon";
import { MyDayView } from "@/components/day-link/my-day-view";
import "@/components/day-link/day-link.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return {
    title: "My day",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    manifest: `/d/${token}/manifest.webmanifest`,
    icons: { apple: `/d/${token}/icon?size=192` },
    appleWebApp: { capable: true, title: "My day", statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

const CLOSED: Record<string, { title: string; body: string }> = {
  off: { title: "This link has been turned off", body: "Ask the couple for a new one." },
  expired: { title: "This link has stopped working", body: "Thanks for helping." },
  throttled: { title: "Too many tries", body: "Wait a few minutes and open the link again." },
  malformed: { title: "This link isn't right", body: "Check you copied all of it, or ask the couple to send it again." },
  not_found: { title: "This link isn't right", body: "Check you copied all of it, or ask the couple to send it again." },
};

export default async function DayLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const resolved = await resolveDayLink(token);

  if (!resolved.ok) {
    const message = CLOSED[resolved.reason] ?? CLOSED.not_found!;
    return (
      <div className="dl">
        <div className="dl-wrap dl-empty" style={{ minHeight: "80dvh", justifyContent: "center" }}>
          <Badge name={resolved.reason === "expired" ? "heart" : "link"} />
          <h1 className="dl-title1">{message.title}</h1>
          <p className="dl-sub">{message.body}</p>
        </div>
      </div>
    );
  }

  const { context } = resolved;
  const data = await loadMyDay(context);
  // The link's label is the person's name, written when it was made.
  const helperName = context.link.label.split(" ")[0] ?? context.link.label;

  return (
    <div className="dl">
      <MyDayView
        token={token}
        helperName={helperName}
        wedding={{ name: context.wedding.name, timeZone: context.wedding.timezone, date: context.wedding.wedding_date }}
        initial={data}
        vapidKey={serverEnv().VAPID_PUBLIC_KEY && serverEnv().VAPID_PRIVATE_KEY ? serverEnv().VAPID_PUBLIC_KEY! : null}
      />
    </div>
  );
}
