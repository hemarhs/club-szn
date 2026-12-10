-- Brings the event that was hard-coded in src/data/events.ts into the database,
-- so the public site keeps showing it once the database becomes the source of truth.
-- Only facts that were already on the site are copied; unknown details stay empty.
insert into events (slug, title, status, phase_override, featured, tagline, summary, description, city, accent,
                    cover_url, cover_alt, poster_url, poster_alt, booking_mode, links, published_at)
values (
  'diwali-szn',
  'Diwali SZN',
  'published',
  'past',
  true,
  'The festival of lights, the SZN way.',
  'Our Diwali celebration in Chennai. Lights, good company and a night of memories with the SZN community.',
  E'Diwali SZN was CLUB SZN''s take on the festival of lights: one evening in Chennai where the community came together to dress up, celebrate and share the season.\n\nThis page collects the photographs, videos and reels from the night. If you were there, look for yourself. If you weren''t, consider this your invitation to the next one.',
  'Chennai',
  'gold',
  '/assets/events/diwali-szn/posters/cover.jpg',
  'Diwali SZN cover',
  '/assets/events/diwali-szn/posters/poster.jpg',
  'Diwali SZN event poster',
  'closed',
  '[{"label": "Instagram", "url": "https://www.instagram.com/club_szn/"}]',
  now()
)
on conflict (slug) do nothing;
