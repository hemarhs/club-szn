# CLUB SZN website

The website for **CLUB SZN** (SZN.), a social community and events brand from Chennai.
Built with **Next.js 16 (App Router) + TypeScript + Framer Motion**. Styling is plain CSS
(a design-token stylesheet plus CSS Modules), so no UI framework is involved.

---

## Run it locally

You need **Node.js 20.9 or newer** (Node 22 LTS recommended): https://nodejs.org

```bash
cd club-szn1          # this folder
npm install           # first time only
npm run dev           # start the dev server
```

Open **http://localhost:3000**. Edits to files (including new photos) show up on refresh.

Production build:

```bash
npm run build
npm run start         # serves the built site on http://localhost:3000
```

`npm run lint` runs the TypeScript type check.

Optional settings: copy `.env.example` to `.env.local` and fill in
`NEXT_PUBLIC_SITE_URL` (your live domain, used for SEO/social cards) and
`NEXT_PUBLIC_CONTACT_ENDPOINT` (see "Contact form" below).

---

## Booking, UPI payments and admin dashboard

The site now includes ticket booking with manual UPI verification and an admin dashboard
at `/admin` (events, bookings, payment verification, tickets and check-in, customers,
waitlist, gallery, notifications, settings, activity log). It needs a Supabase database
and a few environment variables. **Read [docs/ADMIN_SETUP.md](docs/ADMIN_SETUP.md)**.

Without `DATABASE_URL` the public site still works and reads events from
`src/data/events.ts`; once the database is connected, events and galleries are managed
from the admin instead.

Extra scripts: `npm run db:migrate`, `npm run admin:create`, `npm run typecheck`,
`npm run test:e2e`.

---

## Pages

| Route | What it is |
|---|---|
| `/` | Home: hero, featured events carousel, about preview, Diwali SZN spotlight, memories preview, community CTA |
| `/about` | Brand story, values, community, experiences, vision, why join |
| `/events` | Upcoming events + past events |
| `/events/[slug]` | Reusable event detail page (e.g. `/events/diwali-szn`) |
| `/memories` | All past-event galleries |
| `/memories/[slug]` | Full gallery for one event (e.g. `/memories/diwali-szn`): photos, videos, reels, highlights |
| `/contact` | Contact channels + contact form |

---

## Adding your real photos, videos and logo

**Nothing on the site is a fake photo.** Every empty media slot shows a labelled
"placeholder" box that prints the exact file path it is waiting for. Drop a file at
that path and it replaces the placeholder automatically.

```
public/assets/
├── branding/
│   ├── logo.png          ← official SZN. logo (square, transparent or black bg). Used in header/footer.
│   ├── hero.mp4          ← optional: homepage background video (muted, looping, ~10–20s, < 8 MB)
│   ├── hero.jpg          ← optional: homepage background photo (also used as the video's poster)
│   ├── about-01.jpg      ← About section photos (home + about page)
│   ├── about-02.jpg
│   └── about-03.jpg      ← wide banner on the About page
└── events/
    └── diwali-szn/
        ├── posters/
        │   ├── cover.jpg       ← wide cover (landscape, ~2400px wide)
        │   ├── poster.jpg      ← event poster (portrait 4:5)
        │   └── video-01.jpg    ← optional poster frames for videos
        ├── images/
        │   ├── 01.jpg … 12.jpg ← gallery photos
        ├── videos/
        │   ├── 01.mp4 … 03.mp4 ← gallery videos (H.264 .mp4 plays everywhere)
        └── gallery/            ← spare folder for any extra media you want to reference
```

* `.jpg`, `.jpeg`, `.png`, `.webp` and `.avif` are all detected. If the data file says
  `01.jpg` but you add `01.png`, it is still picked up.
* Photos are automatically resized, converted to modern formats and lazy-loaded.
* Until `logo.png` is added, the header uses a simple "SZN." text stand-in. It is
  not a redesign of the logo; it's there only until the real file is added.

### The central data file: `src/data/events.ts`

This one file controls every event, photo, video and Instagram reel. You never
need to edit components to add content.

**Add a photo:** put it in `public/assets/events/diwali-szn/images/` and either
name it in the existing sequence (`13.jpg`, …) and raise the slot count in
`photoSlots("diwali-szn", "Diwali SZN", 12)`, or add an explicit entry:

```ts
gallery: {
  images: [
    ...photoSlots("diwali-szn", "Diwali SZN", 12),
    { type: "image", src: "/assets/events/diwali-szn/images/dance-floor.jpg",
      alt: "Dance floor at Diwali SZN", orientation: "landscape" },
  ],
```

`orientation` (`portrait`, `landscape`, `square`) controls the tile shape in the gallery.
If you have fewer photos than slots, lower the number so no placeholders remain.

**Add an Instagram reel:** paste its public link:

```ts
reels: [
  { url: "https://www.instagram.com/reel/XXXXXXXXXXX/", title: "Diwali SZN recap" },
],
```

Reels use Instagram's official embed. If Instagram blocks the embed (private post,
ad-blocker, network), the site shows a styled card with a "Watch on Instagram" button.
Add `thumbnail: "/assets/events/diwali-szn/posters/reel-01.jpg"` to give that card an image.

**Fill in Diwali SZN details:** in the same entry set `date: "YYYY-MM-DD"`,
`time`, `venue` and `highlights: ["…", "…"]`. Anything left as `null`/empty shows
"to be added" text or a labelled placeholder, never invented details.

**Add a new event:** copy the template at the bottom of `events.ts`. Use
`status: "upcoming"` (it appears under Upcoming, gets a detail page and, with
`featured: true`, joins the homepage carousel). When it's over, switch it to
`status: "past"` and `booking: { mode: "closed" }`: the page swaps its booking area for
"Explore Memories" and a gallery page is created at `/memories/<slug>`.

### Brand settings: `src/data/site.ts`

Instagram link, location, and contact details. `email`, `phone` and
`collaborationsEmail` are `null` until you confirm them; the footer and contact page
show "coming soon" notes in the meantime.

---

## Contact form

The form validates input but **is not connected to an inbox yet**. It says so clearly
on the page, and on submit it tells the visitor the message was *not* sent and
offers to copy it for an Instagram DM.

To connect it, set `NEXT_PUBLIC_CONTACT_ENDPOINT` in `.env.local` to any endpoint that
accepts a JSON `POST` of `{ topic, name, email, subject, message }`, for example a
Formspree form URL, or your own API route. Logic lives in `src/features/contact/service.ts`.

---

## Future booking, tickets and payments

No booking, payment or ticket logic is live, and the site never fakes a booking.
The structure for it is in place:

* `src/features/booking/types.ts`: passes (`general`, `couple`, `group`, `vip`),
  ticket tiers, booking and waitlist records, QR ticket code field.
* `src/features/booking/provider.ts`: the single `BookingProvider` interface
  (`createBooking`, `joinWaitlist`, `getBooking`). Today it is a "not configured"
  provider that always refuses honestly. Implement it against your chosen backend
  (e.g. Razorpay + a database, or a ticketing partner) and swap it in.
* `src/features/booking/BookingPanel.tsx`: the event-page CTA area. Each event's
  `booking.mode` drives it: `coming-soon`, `waitlist`, `tickets`, or `closed`
  (past events → "Explore Memories"). Ticket tiers with `priceInr: null` show "Price TBA".
  An `externalUrl` links out to a ticketing partner if you use one.

Accounts, booking history, digital/QR tickets, admin dashboard and door check-in can be
added as new routes (e.g. `src/app/account`, `src/app/admin`) plus Next.js route
handlers, without changing the existing pages.

---

## Project structure

```
src/
├── app/                 pages (App Router), metadata, sitemap, robots, social card
├── components/
│   ├── layout/          Header (with mobile menu), Footer
│   ├── home/            Hero
│   ├── events/          EventCarousel, EventCard
│   ├── gallery/         GalleryGrid, Lightbox, VideoGallery, InstagramReel, EmptyState
│   └── ui/              Logo, Media (image + placeholder), Reveal animations, Marquee, Icons, PageIntro
├── data/                events.ts (events + media), site.ts (brand settings)
├── features/
│   ├── booking/         future booking architecture (no live functionality)
│   └── contact/         contact form + send service
└── lib/                 types, media resolver, formatting helpers
```

Design tokens (colours, type scale, spacing, buttons) are in `src/app/globals.css`.

**Visual system ("Nocturne")**

* Colour: near-black and deep charcoal, metallic violet and soft lavender as the
  SZN. accent (used with intent, not everywhere), warm white and muted grey for type.
  Each event can carry its own accent: Diwali SZN uses a warm "diya" ember tone.
* Type (all via `next/font`): Archivo, condensed and heavy, for display headlines;
  Instrument Sans for body; Instrument Serif italic for editorial accents; JetBrains
  Mono for small labels, captions and indices.
* Motion: Framer Motion for reveals, the carousel and scroll-driven sections, and
  [Lenis](https://github.com/darkroomengineering/lenis) for smooth scrolling on desktop.
  Everything respects `prefers-reduced-motion` (no intro, no smooth scroll, static
  lighting). The normal system cursor is used everywhere.
* Atmosphere: `src/components/fx/LightField.tsx` draws abstract stage lighting on a
  canvas. It is decoration only and never stands in for event photography.
* First visit: a short opening sequence plays once per browser session
  (`src/components/fx/Preloader.tsx`).
* Empty photo slots render as labelled "light plates" that show the file they expect,
  and missing posters render as clearly tagged placeholder artwork.

## Deploying

The site builds to static pages and deploys as-is to Vercel, Netlify or any Node host.
Set `NEXT_PUBLIC_SITE_URL` to the live domain so social sharing previews use the right URL.
After adding new photos, redeploy (or rebuild) so the production site picks them up.
