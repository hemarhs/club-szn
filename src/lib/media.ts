import fs from "node:fs";
import path from "node:path";
import type {
  EventItem,
  ImageItem,
  InstagramReelItem,
  Resolved,
  VideoItem,
} from "./types";

/**
 * Server-only helpers that check which media files really exist in /public.
 * Missing files become placeholders instead of broken images.
 */

const PUBLIC_DIR = path.join(process.cwd(), "public");
const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp", ".avif"];
const VIDEO_EXT = [".mp4", ".webm"];

const cache = new Map<string, string | null>();

function exists(publicPath: string) {
  try {
    return fs.statSync(path.join(PUBLIC_DIR, decodeURI(publicPath))).isFile();
  } catch {
    return false;
  }
}

/** Returns the real public path (trying sibling extensions) or null. */
export function findAsset(src: string | undefined | null, kind: "image" | "video" = "image") {
  if (!src) return null;
  // Remote files (Supabase Storage) and the dev storage route are served as-is.
  if (/^https?:\/\//.test(src) || src.startsWith("/api/media/")) return src;
  const key = `${kind}:${src}`;
  if (process.env.NODE_ENV === "production" && cache.has(key)) return cache.get(key)!;

  let found: string | null = exists(src) ? src : null;
  if (!found) {
    const ext = path.extname(src);
    const base = src.slice(0, src.length - ext.length);
    for (const alt of kind === "image" ? IMAGE_EXT : VIDEO_EXT) {
      for (const candidate of [base + alt, base + alt.toUpperCase()]) {
        if (exists(candidate)) {
          found = candidate;
          break;
        }
      }
      if (found) break;
    }
  }
  cache.set(key, found);
  return found;
}

export function resolveImage(item: ImageItem): Resolved<ImageItem> {
  const found = findAsset(item.src, "image");
  return { ...item, src: found ?? item.src, available: Boolean(found) };
}

export function resolveVideo(item: VideoItem): Resolved<VideoItem> {
  const found = findAsset(item.src, "video");
  const poster = findAsset(item.poster, "image") ?? undefined;
  return { ...item, src: found ?? item.src, poster, available: Boolean(found) };
}

export function resolveReel(item: InstagramReelItem): InstagramReelItem {
  return { ...item, thumbnail: findAsset(item.thumbnail, "image") ?? undefined };
}

export type ResolvedEvent = Omit<EventItem, "cover" | "poster" | "gallery"> & {
  cover: Resolved<ImageItem>;
  poster?: Resolved<ImageItem>;
  gallery: {
    images: Resolved<ImageItem>[];
    videos: Resolved<VideoItem>[];
    reels: InstagramReelItem[];
  };
};

export function resolveEvent(event: EventItem): ResolvedEvent {
  return {
    ...event,
    cover: resolveImage(event.cover),
    poster: event.poster ? resolveImage(event.poster) : undefined,
    gallery: {
      images: event.gallery.images.map(resolveImage),
      videos: event.gallery.videos.map(resolveVideo),
      reels: event.gallery.reels.map(resolveReel),
    },
  };
}

/** Best available visual for a card: poster → cover → first real photo. */
export function eventVisual(event: ResolvedEvent, prefer: "poster" | "cover" = "cover") {
  const order =
    prefer === "poster"
      ? [event.poster, event.cover]
      : [event.cover, event.poster];
  const real = [...order, ...event.gallery.images].find((i) => i?.available);
  return real ?? (order.find(Boolean) as Resolved<ImageItem>);
}
