import "server-only";
import { cache } from "react";
import { site } from "@/data/site";
import { findAsset, resolveImage } from "@/lib/media";
import type { SiteImages, SiteSlot } from "@/lib/siteImages";
import { db, isDbConfigured } from "./db";
import { isSafeObjectPath, publicUrl } from "./storage";

// One read per request, shared by the layout and page. Keep the bundled
// artwork usable during setup or if the database is temporarily offline.
const publicSettings = cache(async (): Promise<{ images: SiteImages; logo: string | null }> => {
  if (isDbConfigured()) {
    try {
      const [row] = await db()<{ images: SiteImages | null; logo: string | null }[]>`
        select (select value from settings where key = 'site_images') as images,
               (select value->>'logoPath' from settings where key = 'brand') as logo`;
      return { images: row.images ?? {}, logo: row.logo };
    } catch {
      console.warn("[site images] Using bundled artwork while settings are unavailable.");
    }
  }
  return { images: {}, logo: null };
});

export function validLogo(src: string) {
  if (/^\/assets\/[a-zA-Z0-9/_-]+\.(png|jpe?g|webp|avif)$/i.test(src)) return true;
  const base = publicUrl("");
  return src.startsWith(base + "brand/") && isSafeObjectPath(src.slice(base.length));
}

export async function siteLogo() {
  const { logo } = await publicSettings();
  return (logo && validLogo(logo) && findAsset(logo)) || findAsset(site.assets.logo);
}

export async function sitePhotos() {
  const { images } = await publicSettings();
  function photo(slot: SiteSlot, alt: string, fallback = "") {
    const image = images[slot];
    return resolveImage({
      type: "image",
      src: image ? publicUrl(image.path) : fallback,
      alt: image?.alt || alt,
      objectPosition: image ? `${image.x}% ${image.y}%` : undefined,
    });
  }
  return {
    hero: photo("hero", "", site.assets.heroImage),
    heroVideo: images.hero ? null : findAsset(site.assets.heroVideo, "video"),
    community: photo("community", "CLUB SZN community", site.assets.aboutImages[0]),
    night: photo("night", "CLUB SZN event moment", site.assets.aboutImages[1]),
    aboutWide: photo("aboutWide", "The CLUB SZN community", site.assets.aboutImages[2]),
    aboutPortrait: photo("aboutPortrait", "CLUB SZN community moment", site.assets.aboutImages[0]),
    announcement: photo("announcement", "Next SZN"),
    announcementPoster: photo("announcementPoster", "Next SZN poster"),
    formats: {
      parties: photo("parties", "Parties"),
      festive: photo("festive", "Festive celebrations"),
      social: photo("social", "Social gatherings"),
    },
  };
}
