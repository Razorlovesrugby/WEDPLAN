import { DesignFrame } from "@/components/design/design-frame";
import { getPreviewHouseholds } from "@/server/queries/design";
import { GalleryModeration } from "@/components/gallery/gallery-moderation";
import { GallerySettings } from "@/components/gallery/gallery-settings";
import { getGalleryForPlanner, getGallerySettings } from "@/server/queries/gallery";
import { requireWedding } from "@/server/queries/wedding";
import { flag, text } from "@/lib/site/sections";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Photos" };

export default async function GalleryPage() {
  const wedding = await requireWedding();
  const households = await getPreviewHouseholds(wedding.id);
  const [{ pending, approved }, settings] = await Promise.all([
    getGalleryForPlanner(wedding.id),
    getGallerySettings(wedding.id),
  ]);

  return (
    <DesignFrame preview={{ households, anchor: "gallery" }}>
      <PageHeader title="Photos" description={<>Guests add photos from their own invitation link, so everything here is attributable to a
          household and the open internet can&rsquo;t post into your gallery.</>} />

      <GallerySettings
        uploadsOpen={flag(settings, "uploads_open")}
        moderation={text(settings, "moderation") === "auto" ? "auto" : "review"}
      />

      <GalleryModeration pending={pending} approved={approved} />
    </DesignFrame>
  );
}
