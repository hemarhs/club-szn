export const SITE_SLOTS = [
  { id: "hero", label: "Home · Opening background", ratio: "16 / 9", mobile: "9 / 19", hint: "Replaces the opening animation" },
  { id: "community", label: "Home · The SZN community", ratio: "4 / 5" },
  { id: "night", label: "Home · A night out", ratio: "5 / 4" },
  { id: "aboutWide", label: "About · The community", ratio: "16 / 9", mobile: "1 / 1" },
  { id: "aboutPortrait", label: "About · Your people", ratio: "4 / 5" },
  { id: "announcement", label: "Home · Next SZN background", ratio: "16 / 9", mobile: "3 / 4" },
  { id: "announcementPoster", label: "Home · Next SZN poster", ratio: "3 / 4" },
  { id: "parties", label: "Home & About · Parties preview", ratio: "4 / 5", hint: "Shown on hover" },
  { id: "festive", label: "Home & About · Festive celebrations preview", ratio: "4 / 5", hint: "Shown on hover" },
  { id: "social", label: "Home & About · Social gatherings preview", ratio: "4 / 5", hint: "Shown on hover" },
] as const;

export type SiteSlot = (typeof SITE_SLOTS)[number]["id"];
export type SiteImage = { path: string; alt: string; x: number; y: number };
export type SiteImages = Partial<Record<SiteSlot, SiteImage | null>>;
