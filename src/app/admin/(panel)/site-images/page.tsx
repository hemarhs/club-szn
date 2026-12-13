import Link from "next/link";
import { SiteImageEditor } from "@/components/admin/SiteImageEditor";
import { PageHeader, Panel, ui as s } from "@/components/admin/ui";
import { GALLERY_PHOTO_MAX_MB } from "@/lib/gallery";
import { SITE_SLOTS } from "@/lib/siteImages";
import { requirePage } from "@/server/auth";
import { getSetting } from "@/server/settings";
import { publicUrl } from "@/server/storage";

export const metadata = { title: "Site images" };

export default async function SiteImagesPage() {
  await requirePage("settings.manage");
  const images = await getSetting("site_images");
  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Site images"
        description={`Choose a JPG, PNG, WebP or AVIF up to ${GALLERY_PHOTO_MAX_MB} MB. Adjust the crop and save each photo to publish it. Removing a photo restores the original design.`}
        actions={<>
          <a className={s.btn} href="/" target="_blank" rel="noopener">View Home ↗</a>
          <a className={s.btn} href="/about" target="_blank" rel="noopener">View About ↗</a>
        </>}
      />
      <div className={s.headActions}>
        <Link className={s.btn} href="/admin/settings?tab=brand">Site logo</Link>
        <Link className={s.btn} href="/admin/events">Event covers &amp; posters</Link>
        <Link className={s.btn} href="/admin/gallery">Gallery &amp; memories</Link>
      </div>
      <div className={s.cols2}>
        {SITE_SLOTS.map((slot) => {
          const saved = images[slot.id];
          return (
            <Panel key={slot.id} title={slot.label} meta={"hint" in slot ? slot.hint : undefined}>
              <SiteImageEditor slot={slot} saved={saved ?? null} url={saved ? publicUrl(saved.path) : ""} />
            </Panel>
          );
        })}
      </div>
    </>
  );
}
