import type { EventCardData } from "@/components/events/types";
import type { EventItem } from "./types";
import { eventVisual, resolveEvent, type ResolvedEvent } from "./media";
import { eventPlace, formatEventDate } from "./format";

export function toCardData(event: EventItem | ResolvedEvent, prefer: "poster" | "cover" = "cover"): EventCardData {
  const r = "available" in event.cover ? (event as ResolvedEvent) : resolveEvent(event as EventItem);
  const g = r.gallery;
  return {
    slug: r.slug,
    title: r.title,
    status: r.status,
    dateLabel: formatEventDate(r),
    place: eventPlace(r),
    time: r.time,
    summary: r.summary,
    visual: eventVisual(r, prefer),
    poster: eventVisual(r, "poster"),
    accent: r.accent ?? "violet",
    hasMemories: g.images.length + g.videos.length + g.reels.length > 0,
  };
}
