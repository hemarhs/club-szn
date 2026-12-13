import type { BookingConfig } from "@/features/booking/types";

export type Orientation = "portrait" | "landscape" | "square";

export interface ImageItem {
  type: "image";
  /** Path inside /public, e.g. "/assets/events/diwali-szn/images/01.jpg" */
  src: string;
  alt: string;
  objectPosition?: string;
  caption?: string;
  orientation?: Orientation;
}

export interface VideoItem {
  type: "video";
  /** Path inside /public to an .mp4 or .webm file */
  src: string;
  /** Optional still frame shown before playback */
  poster?: string;
  title?: string;
  orientation?: Orientation;
}

export type MediaItem = ImageItem | VideoItem;

export interface InstagramReelItem {
  /** Public Instagram permalink, e.g. https://www.instagram.com/reel/XXXXXXXX/ */
  url: string;
  title?: string;
  /** Optional local thumbnail used by the fallback card */
  thumbnail?: string;
}

export type EventStatus = "upcoming" | "past";

export interface EventItem {
  /** Database id (database-backed events only) */
  id?: string;
  slug: string;
  title: string;
  status: EventStatus;
  /** Show this event in the homepage carousel */
  featured?: boolean;
  /** Selected past event for the homepage Memories badge. */
  homepageMemory?: boolean;
  /** ISO date (YYYY-MM-DD) once confirmed, otherwise null */
  date: string | null;
  /** Free-text time, e.g. "8:00 PM onwards". null if not confirmed */
  time: string | null;
  venue: string | null;
  city: string;
  /** Colour used for the designed placeholder cover art */
  accent?: "gold" | "violet";
  /** Short editorial line used as a heading on the gallery page */
  tagline?: string;
  /** One or two lines used on cards */
  summary: string;
  /** Paragraphs for the detail page */
  description: string[];
  /** Short bullet highlights. Leave empty until confirmed. */
  highlights: string[];
  cover: ImageItem;
  poster?: ImageItem;
  gallery: {
    images: ImageItem[];
    videos: VideoItem[];
    reels: InstagramReelItem[];
  };
  links?: { label: string; url: string }[];
  booking: BookingConfig;
}

/** Media after the server has checked which files actually exist. */
export type Resolved<T> = T & { available: boolean };
