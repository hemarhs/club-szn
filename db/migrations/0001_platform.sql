-- =====================================================================
--  CLUB SZN platform schema: events, ticketing, manual UPI payments,
--  tickets + check-in, waitlist, gallery, notifications, admin + audit.
--
--  All money is stored in paise (integer). All timestamps are timestamptz
--  and displayed in Asia/Kolkata by the application.
--
--  Access model: the Next.js server is the only client. It connects with
--  DATABASE_URL (server-side only). Row Level Security is enabled on every
--  table with NO policies, so Supabase's public REST/GraphQL API (anon or
--  authenticated keys) can read or write nothing.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Admin accounts ----------
create table admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null,
  role text not null check (role in ('super_admin', 'event_manager', 'checkin_staff')),
  extra_permissions text[] not null default '{}',
  password_hash text,
  status text not null default 'active' check (status in ('active', 'disabled')),
  failed_attempts int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references admin_users(id)
);
create unique index admin_users_email_key on admin_users (lower(email));

create table admin_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references admin_users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  ip text,
  user_agent text
);
create index admin_sessions_admin_idx on admin_sessions (admin_id);

create table password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references admin_users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references admin_users(id)
);

-- Generic fixed-window rate limiter (login, booking, UTR submission, …)
create table rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count int not null
);

-- ---------- Settings ----------
create table settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references admin_users(id)
);

-- ---------- Events ----------
create table events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  publish_at timestamptz,             -- scheduled publication (status stays 'published', hidden until then)
  phase_override text check (phase_override in ('upcoming', 'past')),
  featured boolean not null default false,
  tagline text,
  summary text not null default '',
  description text not null default '',
  highlights text[] not null default '{}',
  rules text[] not null default '{}',
  venue text,
  address text,
  city text not null default 'Chennai',
  map_url text,
  starts_at timestamptz,
  ends_at timestamptz,
  time_label text,
  accent text not null default 'violet' check (accent in ('violet', 'gold')),
  cover_url text,
  cover_alt text,
  poster_url text,
  poster_alt text,
  booking_mode text not null default 'coming-soon'
    check (booking_mode in ('closed', 'coming-soon', 'waitlist', 'tickets')),
  booking_opens_at timestamptz,
  booking_closes_at timestamptz,
  max_per_booking int not null default 10 check (max_per_booking between 1 and 50),
  booking_note text,
  external_url text,
  links jsonb not null default '[]',
  extra_fields jsonb not null default '[]', -- event-specific booking questions
  published_at timestamptz,
  archived_at timestamptz,
  created_by uuid references admin_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create index events_status_idx on events (status, starts_at);

create table ticket_categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete restrict,
  name text not null,
  kind text not null default 'general' check (kind in ('general', 'couple', 'group', 'vip')),
  description text,
  price_paise int not null check (price_paise >= 0),
  admits int not null default 1 check (admits between 1 and 20),
  capacity int not null check (capacity >= 0),
  reserved int not null default 0 check (reserved >= 0),
  sold int not null default 0 check (sold >= 0),
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Inventory can never go negative or oversell.
  constraint ticket_inventory_within_capacity check (reserved + sold <= capacity)
);
create index ticket_categories_event_idx on ticket_categories (event_id, sort_order);

create table event_media (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete restrict,
  kind text not null check (kind in ('image', 'video', 'reel')),
  url text not null,
  storage_path text,
  poster_url text,
  caption text,
  alt text,
  orientation text check (orientation in ('portrait', 'landscape', 'square')),
  sort_order int not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references admin_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index event_media_event_idx on event_media (event_id, status, sort_order);

-- ---------- Customers ----------
create table customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index customers_email_key on customers (lower(email));
create index customers_phone_idx on customers (phone);

-- ---------- Bookings ----------
create table bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                       -- public booking ID, e.g. SZN-7K3XQ9
  access_hash text not null,                       -- sha256 of the customer's private link token
  idempotency_key text not null unique,            -- stops duplicate form submissions
  event_id uuid not null references events(id) on delete restrict,
  ticket_category_id uuid not null references ticket_categories(id) on delete restrict,
  customer_id uuid not null references customers(id) on delete restrict,
  quantity int not null check (quantity > 0),
  unit_price_paise int not null check (unit_price_paise >= 0),
  amount_paise int not null check (amount_paise >= 0),
  status text not null default 'awaiting_payment' check (status in
    ('awaiting_payment', 'payment_submitted', 'confirmed', 'expired', 'cancelled', 'rejected')),
  -- Where this booking's seats are counted in ticket_categories:
  --   held     → in `reserved`;  sold → in `sold`;  released → in neither.
  inventory_state text not null default 'held' check (inventory_state in ('held', 'sold', 'released')),
  hold_expires_at timestamptz not null,
  refund_status text not null default 'none' check (refund_status in ('none', 'pending', 'refunded')),
  late_payment boolean not null default false,
  extra jsonb not null default '{}',
  confirmed_at timestamptz,
  expired_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_paise = unit_price_paise * quantity)
);
create index bookings_event_idx on bookings (event_id, status);
create index bookings_customer_idx on bookings (customer_id);
create index bookings_created_idx on bookings (created_at desc);
create index bookings_hold_idx on bookings (hold_expires_at) where status = 'awaiting_payment';

create table booking_events (           -- per-booking history timeline
  id bigint generated always as identity primary key,
  booking_id uuid not null references bookings(id) on delete restrict,
  kind text not null,
  message text not null,
  admin_id uuid references admin_users(id),
  data jsonb,
  created_at timestamptz not null default now()
);
create index booking_events_booking_idx on booking_events (booking_id, created_at);

-- ---------- Payments ----------
create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete restrict,
  method text not null default 'upi_qr' check (method in ('upi_qr', 'gateway')),
  provider text not null default 'manual',          -- 'manual' today; a gateway name later
  provider_ref text,                                -- gateway payment id for future callbacks
  amount_paise int not null check (amount_paise >= 0),
  status text not null default 'awaiting_payment' check (status in (
    'awaiting_payment', 'payment_submitted', 'verification_pending', 'verified', 'failed',
    'expired', 'refund_pending', 'refunded', 'rejected')),
  utr text,
  payer_name text,
  screenshot_path text,
  submitted_at timestamptz,
  verified_by uuid references admin_users(id),
  verified_at timestamptz,
  rejected_by uuid references admin_users(id),
  rejected_at timestamptz,
  rejection_reason text,
  refunded_at timestamptz,
  refund_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (utr is null or utr ~ '^[A-Za-z0-9]{6,35}$')
);
create index payments_booking_idx on payments (booking_id);
create index payments_status_idx on payments (status, submitted_at desc);
-- One open payment attempt per booking.
create unique index payments_one_open_per_booking on payments (booking_id)
  where status in ('awaiting_payment', 'payment_submitted', 'verification_pending');
-- A UTR can back only one live/verified payment.
create unique index payments_utr_unique on payments (upper(utr))
  where utr is not null and status not in ('rejected', 'failed', 'expired');
-- At most one verified (or refund-tracked) payment per booking.
create unique index payments_one_verified_per_booking on payments (booking_id)
  where status in ('verified', 'refund_pending', 'refunded');

-- ---------- Tickets + check-in ----------
create table tickets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                      -- e.g. TKT-8KD2-QX7M
  booking_id uuid not null references bookings(id) on delete restrict,
  event_id uuid not null references events(id) on delete restrict,
  ticket_category_id uuid not null references ticket_categories(id) on delete restrict,
  seq int not null check (seq > 0),
  admits int not null default 1,
  holder_name text not null,
  status text not null default 'valid' check (status in ('valid', 'checked_in', 'cancelled')),
  checked_in_at timestamptz,
  checked_in_by uuid references admin_users(id),
  created_at timestamptz not null default now(),
  unique (booking_id, seq)                         -- a booking's tickets can never be issued twice
);
create index tickets_event_idx on tickets (event_id, status);

create table checkins (                            -- every scan attempt, admitted or not
  id bigint generated always as identity primary key,
  ticket_id uuid references tickets(id) on delete restrict,
  event_id uuid references events(id) on delete restrict,
  scanned_code text not null,
  result text not null check (result in
    ('admitted', 'already_checked_in', 'invalid', 'wrong_event', 'unpaid', 'cancelled')),
  admin_id uuid references admin_users(id),
  created_at timestamptz not null default now()
);
create unique index checkins_one_admit_per_ticket on checkins (ticket_id) where result = 'admitted';
create index checkins_event_idx on checkins (event_id, created_at desc);

-- Check-in staff can be limited to specific events.
create table admin_event_assignments (
  admin_id uuid not null references admin_users(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  primary key (admin_id, event_id)
);

-- ---------- Waitlist ----------
create table waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete restrict,
  ticket_category_id uuid references ticket_categories(id) on delete set null,
  name text not null,
  email text not null,
  phone text not null,
  quantity int not null default 1 check (quantity between 1 and 50),
  status text not null default 'waiting' check (status in ('waiting', 'contacted', 'converted', 'not_interested')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index waitlist_one_active_per_email on waitlist_entries (event_id, lower(email))
  where status in ('waiting', 'contacted');
create index waitlist_event_idx on waitlist_entries (event_id, created_at);

-- ---------- Notes (bookings, customers, payments) ----------
create table admin_notes (
  id bigint generated always as identity primary key,
  entity_type text not null check (entity_type in ('booking', 'customer', 'payment', 'waitlist')),
  entity_id uuid not null,
  admin_id uuid not null references admin_users(id),
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index admin_notes_entity_idx on admin_notes (entity_type, entity_id, created_at);

-- ---------- Notifications ----------
create table notification_templates (
  key text primary key,
  subject text not null,
  body text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references admin_users(id)
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('email', 'whatsapp', 'dashboard')),
  template_key text not null,
  recipient text not null,
  booking_id uuid references bookings(id) on delete set null,
  subject text,
  body text not null,
  -- 'skipped' = the channel's provider is not configured; nothing was sent.
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  error text,
  provider_message_id text,
  read_at timestamptz,                               -- dashboard notifications only
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index notifications_created_idx on notifications (created_at desc);
create index notifications_booking_idx on notifications (booking_id);

-- ---------- Audit log (append-only) ----------
create table audit_logs (
  id bigint generated always as identity primary key,
  admin_id uuid references admin_users(id),
  actor text not null,                               -- admin email, 'customer', or 'system'
  action text not null,
  entity_type text,
  entity_id text,
  summary text,
  before jsonb,
  after jsonb,
  ip text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs (created_at desc);
create index audit_logs_entity_idx on audit_logs (entity_type, entity_id);

create or replace function forbid_audit_change() returns trigger language plpgsql as $$
begin
  raise exception 'audit_logs is append-only';
end $$;
create trigger audit_logs_append_only before update or delete on audit_logs
  for each row execute function forbid_audit_change();
create trigger audit_logs_no_truncate before truncate on audit_logs
  for each statement execute function forbid_audit_change();

-- ---------- Expire stale holds (called by the app and by the cron route) ----------
create or replace function expire_stale_holds()
returns table (booking_id uuid) language sql as $$
  with exp as (
    update bookings b
       set status = 'expired', inventory_state = 'released', expired_at = now(), updated_at = now()
     where b.status = 'awaiting_payment' and b.hold_expires_at <= now() and b.inventory_state = 'held'
    returning b.id, b.ticket_category_id, b.quantity
  ), inv as (
    update ticket_categories c
       set reserved = c.reserved - s.q, updated_at = now()
      from (select ticket_category_id, sum(quantity)::int q from exp group by 1) s
     where c.id = s.ticket_category_id
    returning c.id
  ), pay as (
    update payments p set status = 'expired', updated_at = now()
      from exp where p.booking_id = exp.id and p.status = 'awaiting_payment'
    returning p.id
  ), hist as (
    insert into booking_events (booking_id, kind, message)
    select id, 'expired', 'Payment window ended. Reserved tickets were released.' from exp
    returning id
  )
  select id from exp
$$;

-- ---------- Row Level Security: deny all for Supabase API roles ----------
do $$
declare t text;
begin
  foreach t in array array['admin_users','admin_sessions','password_reset_tokens','rate_limits','settings',
    'events','ticket_categories','event_media','customers','bookings','booking_events','payments','tickets',
    'checkins','admin_event_assignments','waitlist_entries','admin_notes','notification_templates',
    'notifications','audit_logs']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- ---------- Defaults ----------
insert into settings (key, value) values
  ('payment', '{"merchantName": null, "upiId": null, "qrImagePath": null, "instructions": null, "holdMinutes": 5, "supportPhone": null, "supportEmail": null, "acceptingPayments": false}'),
  ('brand', '{"name": "CLUB SZN", "contactEmail": null, "supportPhone": null, "instagram": "https://www.instagram.com/club_szn/", "logoPath": null}'),
  ('event_defaults', '{"maxPerBooking": 10, "bookingCloseHoursBefore": 0, "rules": []}'),
  ('system', '{"timezone": "Asia/Kolkata", "currency": "INR", "emailEnabled": true, "whatsappEnabled": false, "customerExportRoles": ["super_admin"]}');

insert into notification_templates (key, subject, body) values
  ('booking_created', 'Your CLUB SZN booking {{bookingCode}} is reserved',
   E'Hi {{customerName}},\n\nWe''ve held {{quantity}} × {{ticketCategory}} for {{eventTitle}} until {{holdExpiresAt}}.\nAmount due: {{amount}}.\n\nComplete your UPI payment and submit the transaction reference (UTR) here:\n{{bookingUrl}}\n\nYour booking is confirmed only after our team verifies the payment.\n\n— CLUB SZN'),
  ('payment_submitted', 'We received your payment details for {{bookingCode}}',
   E'Hi {{customerName}},\n\nThanks. We received UTR {{utr}} for booking {{bookingCode}} ({{eventTitle}}, {{amount}}).\nOur team will verify it against our UPI account. You''ll hear from us once it is checked.\n\nThis is not a ticket yet.\n\nTrack your booking: {{bookingUrl}}\n\n— CLUB SZN'),
  ('payment_verified', 'You''re in: {{eventTitle}} tickets ({{bookingCode}})',
   E'Hi {{customerName}},\n\nYour payment for booking {{bookingCode}} has been verified and your booking is confirmed.\n{{quantity}} × {{ticketCategory}} for {{eventTitle}} ({{eventDate}}).\n\nYour tickets with QR codes: {{ticketsUrl}}\nShow the QR code at the entrance.\n\n— CLUB SZN'),
  ('payment_rejected', 'Payment for {{bookingCode}} could not be verified',
   E'Hi {{customerName}},\n\nWe could not verify the payment submitted for booking {{bookingCode}} ({{eventTitle}}).\nReason: {{reason}}\n\n{{nextStep}}\n\nNeed help? Reply to this email or contact us: {{supportContact}}\n\n— CLUB SZN'),
  ('booking_expired', 'Your reservation {{bookingCode}} has expired',
   E'Hi {{customerName}},\n\nThe payment window for booking {{bookingCode}} ({{eventTitle}}) ended, so the held tickets were released.\n\nIf you already paid, contact us with your UTR and we will review it: {{supportContact}}\n\n— CLUB SZN'),
  ('ticket_issued', 'Your tickets for {{eventTitle}}',
   E'Hi {{customerName}},\n\n{{ticketCount}} ticket(s) have been issued for booking {{bookingCode}}.\nOpen them here: {{ticketsUrl}}\n\n— CLUB SZN'),
  ('booking_cancelled', 'Booking {{bookingCode}} has been cancelled',
   E'Hi {{customerName}},\n\nBooking {{bookingCode}} for {{eventTitle}} has been cancelled.\n{{reason}}\n\nQuestions? {{supportContact}}\n\n— CLUB SZN'),
  ('event_update', 'Update: {{eventTitle}}',
   E'Hi {{customerName}},\n\n{{message}}\n\n— CLUB SZN'),
  ('password_reset', 'Reset your CLUB SZN admin password',
   E'Hi {{adminName}},\n\nUse this link within 60 minutes to set a new password:\n{{resetUrl}}\n\nIf you did not ask for this, ignore this email.\n\n— CLUB SZN');
