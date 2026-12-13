import "server-only";
import { cache } from "react";
import * as staticData from "@/data/events";
import type { EventItem, ImageItem, InstagramReelItem, Orientation, VideoItem } from "@/lib/types";
import { db, isDbConfigured } from "./db";
import { getSetting, paymentReady } from "./settings";
import { TZ } from "@/lib/money";

/**
 * Public event catalogue.
 *
 * When DATABASE_URL is set, the database is the single source of truth:
 * only published events (and published media) appear, and admin changes
 * show up on the next request. Without a database (e.g. before setup), the
 * site keeps serving the original static file src/data/events.ts so the
 * public website never breaks.
 */

type EventRow = {
  id: string;
  slug: string;
  title: string;
  phase_override: "upcoming" | "past" | null;
  featured: boolean;
  selected_memory: boolean | null;
  tagline: string | null;
  summary: string;
  description: string;
  highlights: string[];
  rules: string[];
  venue: string | null;
  city: string;
  starts_at: Date | null;
  ends_at: Date | null;
  time_label: string | null;
  accent: "violet" | "gold";
  cover_url: string | null;
  cover_alt: string | null;
  poster_url: string | null;
  poster_alt: string | null;
  booking_mode: EventItem["booking"]["mode"];
  booking_opens_at: Date | null;
  booking_closes_at: Date | null;
  max_per_booking: number;
  booking_note: string | null;
  external_url: string | null;
  links: { label: string; url: string }[];
  extra_fields: { key: string; label: string; required?: boolean }[];
};

const istDate = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const istTime = (d: Date) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(d).toUpperCase();

export function eventPhase(e: { phase_override: string | null; starts_at: Date | null; ends_at: Date | null }, now = Date.now()): "upcoming" | "past" {
  if (e.phase_override === "upcoming" || e.phase_override === "past") return e.phase_override;
  const end = e.ends_at ?? (e.starts_at ? new Date(e.starts_at.getTime() + 12 * 3600_000) : null);
  return end && end.getTime() < now ? "past" : "upcoming";
}

// Manual "past" labels allow undated archives, but never promote an event
// with a future start or end as a memory on the homepage.
export function canShowHomepageMemory(e: Pick<EventRow, "starts_at" | "ends_at" | "phase_override">, now = Date.now()) {
  return eventPhase(e, now) === "past"
    && (!e.starts_at || e.starts_at.getTime() <= now)
    && (!e.ends_at || e.ends_at.getTime() <= now);
}

const loadFromDb = cache(async (): Promise<EventItem[]> => {
  const sql = db();
  const [rows, cats, media, pay] = await Promise.all([
    sql<EventRow[]>`
      select id, slug, title, phase_override, featured, tagline, summary, description, highlights, rules, venue, city,
             starts_at, ends_at, time_label, accent, cover_url, cover_alt, poster_url, poster_alt, booking_mode,
             booking_opens_at, booking_closes_at, max_per_booking, booking_note, external_url, links, extra_fields,
             id::text = (select value->>'eventId' from settings where key = 'homepage_memories') as selected_memory
        from events
       where status = 'published' and (publish_at is null or publish_at <= now())`,
    sql<{ id: string; event_id: string; name: string; kind: string; description: string | null; price_paise: number; admits: number; available: number }[]>`
      select c.id, c.event_id, c.name, c.kind, c.description, c.price_paise, c.admits,
             greatest(c.capacity - c.reserved - c.sold, 0)::int as available
        from ticket_categories c join events e on e.id = c.event_id
       where c.is_active and e.status = 'published'
       order by c.sort_order, c.price_paise`,
    sql<{ event_id: string; kind: string; url: string; poster_url: string | null; caption: string | null; alt: string | null; orientation: Orientation | null }[]>`
      select m.event_id, m.kind, m.url, m.poster_url, m.caption, m.alt, m.orientation
        from event_media m join events e on e.id = m.event_id
       where m.status = 'published' and e.status = 'published'
       order by m.sort_order, m.created_at`,
    getSetting("payment"),
  ]);
  const payOk = paymentReady(pay);

  return rows.map((r): EventItem => {
    const own = media.filter((m) => m.event_id === r.id);
    const images: ImageItem[] = own
      .filter((m) => m.kind === "image")
      .map((m) => ({ type: "image", src: m.url, alt: m.alt || m.caption || `${r.title} photo`, caption: m.caption ?? undefined, orientation: m.orientation ?? undefined }));
    const videos: VideoItem[] = own
      .filter((m) => m.kind === "video")
      .map((m) => ({ type: "video", src: m.url, poster: m.poster_url ?? undefined, title: m.caption ?? `${r.title} video`, orientation: m.orientation ?? "portrait" }));
    const reels: InstagramReelItem[] = own.filter((m) => m.kind === "reel").map((m) => ({ url: m.url, title: m.caption ?? undefined }));
    const tiers = cats
      .filter((c) => c.event_id === r.id)
      .map((c) => ({
        id: c.id,
        type: (["general", "couple", "group", "vip"].includes(c.kind) ? c.kind : "general") as "general",
        name: c.name,
        priceInr: c.price_paise / 100,
        description: c.description ?? undefined,
        admits: c.admits,
        available: c.available,
      }));
    const phase = eventPhase(r);
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      status: phase,
      featured: r.featured,
      homepageMemory: Boolean(r.selected_memory) && canShowHomepageMemory(r),
      date: r.starts_at ? istDate(r.starts_at) : null,
      time: r.time_label || (r.starts_at ? `${istTime(r.starts_at)} onwards` : null),
      venue: r.venue,
      city: r.city,
      accent: r.accent,
      tagline: r.tagline ?? undefined,
      summary: r.summary,
      description: r.description.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
      highlights: r.highlights,
      cover: {
        type: "image",
        src: r.cover_url || `/assets/events/${r.slug}/posters/cover.jpg`,
        alt: r.cover_alt || `${r.title} cover`,
        orientation: "landscape",
      },
      poster: {
        type: "image",
        src: r.poster_url || `/assets/events/${r.slug}/posters/poster.jpg`,
        alt: r.poster_alt || `${r.title} poster`,
        orientation: "portrait",
      },
      gallery: { images, videos, reels },
      links: r.links,
      booking: {
        mode: phase === "past" ? "closed" : r.booking_mode,
        tiers,
        externalUrl: r.external_url ?? undefined,
        note: r.booking_note ?? undefined,
        live: payOk && r.booking_mode === "tickets",
        opensAt: r.booking_opens_at?.toISOString() ?? null,
        closesAt: (r.booking_closes_at ?? r.starts_at)?.toISOString() ?? null,
        maxPerBooking: r.max_per_booking,
        extraFields: r.extra_fields,
        rules: r.rules,
      },
    };
  });
});

const CATALOG_TIMEOUT_MS = Number(process.env.CATALOG_TIMEOUT_MS || 5000);

export const getEvents = cache(async (): Promise<EventItem[]> => {
  if (!isDbConfigured()) return staticData.events;
  try {
    // If the database is slow (locked tables, overloaded pooler), don't leave visitors on the
    // loading screen: after a few seconds fall back to the static event list.
    return await Promise.race([
      loadFromDb(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`database didn't answer within ${CATALOG_TIMEOUT_MS} ms`)), CATALOG_TIMEOUT_MS),
      ),
    ]);
  } catch (e) {
    // Never take the public site down because the database is unreachable.
    console.error("[catalog] database unavailable, serving static events:", (e as Error)?.message ?? e);
    return staticData.events;
  }
});

const byDateDesc = (a: EventItem, b: EventItem) => (b.date ?? "").localeCompare(a.date ?? "");
const byDateAsc = (a: EventItem, b: EventItem) => (a.date ?? "9999").localeCompare(b.date ?? "9999");

export async function getEvent(slug: string) {
  return (await getEvents()).find((e) => e.slug === slug);
}
export async function getUpcomingEvents() {
  return (await getEvents()).filter((e) => e.status === "upcoming").sort(byDateAsc);
}
export async function getPastEvents() {
  return (await getEvents()).filter((e) => e.status === "past").sort(byDateDesc);
}
export async function getFeaturedEvents() {
  const [up, past] = await Promise.all([getUpcomingEvents(), getPastEvents()]);
  return [...up.filter((e) => e.featured), ...past.filter((e) => e.featured)];
}
