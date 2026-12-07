/**
 * Brand-level settings. Edit here; every page reads from this file.
 *
 * Contact details are intentionally `null` until CLUB SZN confirms them.
 * Components show a clearly-marked placeholder whenever a value is null.
 */
export const site = {
  name: "CLUB SZN",
  shortName: "SZN.",
  tagline: "it's social szn",
  description:
    "CLUB SZN is a Chennai-based social community creating parties, celebrations and gatherings that bring good people together.",
  location: { city: "Chennai", country: "India" },
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  social: {
    instagram: {
      handle: "@club_szn",
      url: "https://www.instagram.com/club_szn/",
    },
  },
  contact: {
    // TODO(CLUB SZN): add confirmed details. Leave null to show a placeholder.
    email: null as string | null,
    phone: null as string | null,
    collaborationsEmail: null as string | null,
  },
  /**
   * Brand assets. If a file is missing, the site falls back to a
   * clearly-labelled typographic stand-in (see components/ui/Logo.tsx).
   */
  assets: {
    logo: "/assets/branding/logo.png",
    heroVideo: "/assets/branding/hero.mp4",
    heroImage: "/assets/branding/hero.jpg",
    aboutImages: [
      "/assets/branding/about-01.jpg",
      "/assets/branding/about-02.jpg",
      "/assets/branding/about-03.jpg",
    ],
    ogImage: "/assets/branding/og.jpg",
  },
} as const;

export const navigation = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Events", href: "/events" },
  { label: "Memories", href: "/memories" },
  { label: "Contact", href: "/contact" },
] as const;
