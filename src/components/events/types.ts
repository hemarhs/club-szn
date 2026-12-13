import type { ImageItem, Resolved } from "@/lib/types";

/** Serializable shape passed from server pages to client event components. */
export interface EventCardData {
  slug: string;
  title: string;
  status: "upcoming" | "past";
  dateLabel: string;
  place: string;
  time: string | null;
  summary: string;
  visual: Resolved<ImageItem>;
  poster: Resolved<ImageItem>;
  hasMemories: boolean;
  accent: "gold" | "violet";
}
