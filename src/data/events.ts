import type { EventItem, ImageItem, VideoItem } from "@/lib/types";

/* =====================================================================
 *  CLUB SZN — CENTRAL EVENT + MEDIA DATA
 * =====================================================================
 *
 *  This is the only file you need to edit to add events, photos,
 *  videos or Instagram reels. Pages and galleries adapt automatically.
 *
 *  ADD A PHOTO
 *    1. Drop the file in  public/assets/events/<event-slug>/images/
 *    2. Add an entry to that event's `gallery.images` below.
 *    (Tip: the slots below already point at 01.jpg, 02.jpg, …  If you
 *     name your files that way they appear with no edits. .jpeg, .png
 *     and .webp with the same name are detected automatically.)
 *
 *  ADD A VIDEO
 *    Drop an .mp4 in  public/assets/events/<event-slug>/videos/
 *    and add it to `gallery.videos`. Optional poster image → posters/.
 *
 *  ADD AN INSTAGRAM REEL
 *    Paste the public permalink into `gallery.reels`, e.g.
 *    { url: "https://www.instagram.com/reel/XXXXXXXXX/", title: "..." }
 *
 *  ADD A NEW EVENT
 *    Copy the template at the bottom of this file into `events`.
 *    Use status "upcoming" for future events and "past" afterwards.
 *
 *  Any file that doesn't exist yet renders as a clearly-labelled
 *  placeholder showing the exact path it expects.
 * ===================================================================== */

/** Helper: numbered photo slots → /assets/events/<slug>/images/01.jpg … */
function photoSlots(slug: string, title: string, count: number): ImageItem[] {
  // A repeating sequence that tiles the gallery grid without gaps
  const shapes: ImageItem["orientation"][] = [
    "portrait", "landscape", "landscape", "portrait", "square", "square",
    "square", "portrait", "landscape", "portrait", "portrait", "portrait",
  ];
  return Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return {
      type: "image",
      src: `/assets/events/${slug}/images/${n}.jpg`,
      alt: `${title}, photo ${n}`,
      orientation: shapes[i % shapes.length],
    };
  });
}

function videoSlots(slug: string, title: string, count: number): VideoItem[] {
  return Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return {
      type: "video",
      src: `/assets/events/${slug}/videos/${n}.mp4`,
      poster: `/assets/events/${slug}/posters/video-${n}.jpg`,
      title: `${title}, video ${n}`,
      orientation: "portrait",
    };
  });
}

export const events: EventItem[] = [
  /* ------------------------------------------------------------------ */
  {
    slug: "diwali-szn",
    title: "Diwali SZN",
    status: "past",
    featured: true,
    // TODO(CLUB SZN): add the confirmed date as "YYYY-MM-DD".
    date: null,
    time: null,
    // TODO(CLUB SZN): add the venue name if you want it shown.
    venue: null,
    city: "Chennai",
    accent: "gold",
    tagline: "The festival of lights, the SZN way.",
    summary:
      "Our Diwali celebration in Chennai. Lights, good company and a night of memories with the SZN community.",
    description: [
      "Diwali SZN was CLUB SZN's take on the festival of lights: one evening in Chennai where the community came together to dress up, celebrate and share the season.",
      "This page collects the photographs, videos and reels from the night. If you were there, look for yourself. If you weren't, consider this your invitation to the next one.",
    ],
    // TODO(CLUB SZN): add real highlights, e.g. ["Live DJ set", "Festive dress code"].
    highlights: [],
    cover: {
      type: "image",
      src: "/assets/events/diwali-szn/posters/cover.jpg",
      alt: "Diwali SZN cover",
      orientation: "landscape",
    },
    poster: {
      type: "image",
      src: "/assets/events/diwali-szn/posters/poster.jpg",
      alt: "Diwali SZN event poster",
      orientation: "portrait",
    },
    gallery: {
      images: photoSlots("diwali-szn", "Diwali SZN", 12),
      videos: videoSlots("diwali-szn", "Diwali SZN", 3),
      reels: [
        // { url: "https://www.instagram.com/reel/XXXXXXXXXXX/", title: "Diwali SZN recap" },
      ],
    },
    links: [{ label: "Instagram", url: "https://www.instagram.com/club_szn/" }],
    booking: { mode: "closed" },
  },
];

/* --------------------------------------------------------------------
 *  TEMPLATE: copy into the `events` array above for a new event
 * --------------------------------------------------------------------
 *  {
 *    slug: "new-years-szn",               // used in the URL: /events/new-years-szn
 *    title: "New Year's SZN",
 *    status: "upcoming",
 *    featured: true,
 *    date: "2027-12-31",
 *    time: "8:00 PM onwards",
 *    venue: "Venue name",
 *    city: "Chennai",
 *    summary: "One or two lines for cards.",
 *    description: ["Paragraph one.", "Paragraph two."],
 *    highlights: ["Highlight one", "Highlight two"],
 *    cover:  { type: "image", src: "/assets/events/new-years-szn/posters/cover.jpg",  alt: "…" },
 *    poster: { type: "image", src: "/assets/events/new-years-szn/posters/poster.jpg", alt: "…", orientation: "portrait" },
 *    gallery: { images: [], videos: [], reels: [] },
 *    booking: {
 *      mode: "coming-soon",               // "coming-soon" | "waitlist" | "tickets" | "closed"
 *      tiers: [
 *        { id: "ga",     type: "general", name: "General Admission", priceInr: null },
 *        { id: "couple", type: "couple",  name: "Couple Pass",       priceInr: null, admits: 2 },
 *        { id: "vip",    type: "vip",     name: "VIP",               priceInr: null },
 *      ],
 *    },
 *  },
 * ------------------------------------------------------------------ */

/* ---------- Query helpers (used by pages) ---------- */

const byDateDesc = (a: EventItem, b: EventItem) =>
  (b.date ?? "").localeCompare(a.date ?? "");
const byDateAsc = (a: EventItem, b: EventItem) =>
  (a.date ?? "9999").localeCompare(b.date ?? "9999");

export const getEvent = (slug: string) => events.find((e) => e.slug === slug);
export const getUpcomingEvents = () =>
  events.filter((e) => e.status === "upcoming").sort(byDateAsc);
export const getPastEvents = () =>
  events.filter((e) => e.status === "past").sort(byDateDesc);
export const getFeaturedEvents = () => [
  ...getUpcomingEvents().filter((e) => e.featured),
  ...getPastEvents().filter((e) => e.featured),
];
