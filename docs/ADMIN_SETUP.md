# CLUB SZN booking platform: setup and operations

This guide covers the ticketing, UPI payment and admin system added to the website:

- the public checkout at `/events/<slug>`, the payment page at `/booking/<code>` and the ticket page at `/booking/<code>/tickets`;
- the admin dashboard at `/admin`.

**Nothing here is live until the steps in "What you need to provide" are done.** Until then:

- The public site keeps working and reads events from `src/data/events.ts`.
- `/admin` shows a setup screen.
- Customers can't book.

---

## 1. What you need to provide

| Item | Where it goes | Why |
|---|---|---|
| A Supabase project | Vercel env vars `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Database and file storage |
| Two storage buckets: `media` (**public**) and `private` (**private**) | Supabase → Storage | Posters and gallery go in `media`. Customer payment screenshots go in `private`. |
| `TICKET_SIGNING_SECRET` (32+ random characters) | Vercel env var | Signs ticket codes, receipt links and customer booking links |
| `CRON_SECRET` (16+ random characters) | Vercel env var | Protects the daily housekeeping job |
| The **official** merchant UPI ID, merchant name | Admin → Settings → Payments | Checkout generates a UPI request for the saved booking total. |
| Support phone or email for payment problems | Admin → Settings → Payments | Shown on the payment page |
| Optional: a Resend account with a verified sending domain | `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | Booking, payment and ticket emails. Without it, emails are recorded as "skipped" and never reported as sent. |
| Optional: WhatsApp Business provider | Not connected yet | WhatsApp is an integration point only. Messages are logged as "skipped". |

To generate a secret, run:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Don't change `TICKET_SIGNING_SECRET` after launch. Changing it invalidates issued ticket codes, receipt links and booking links.

---

## 2. Supabase

1. Create a project at https://supabase.com. Pick the Mumbai region (`ap-south-1`) so it's close to customers.
2. Get the database URL: **Project Settings → Database → Connection string → Transaction pooler** (port 6543). Put your database password into it. This is `DATABASE_URL`.
3. Get the API values: **Project Settings → API**.
   - Project URL → `SUPABASE_URL`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY`
   - The service-role key is **server-only**. Never put it in a `NEXT_PUBLIC_` variable or in code.
4. Create the buckets: **Storage → New bucket**.
   - `media` with **Public bucket ON**
   - `private` with **Public bucket OFF**
5. Run the migrations from your PC once. Put `DATABASE_URL` in `.env.local`, then run:

   ```bash
   npm install
   npm run db:migrate
   ```

   This creates every table and the default settings and email templates. It also imports Diwali SZN as a published past event. Running it again is safe, because applied migrations are skipped.

6. Create the first Super Admin:

   ```bash
   npm run admin:create -- --email you@yourdomain.com --name "Your Name"
   ```

   The script asks for a password (at least 10 characters, with letters and a number). To add more admins later, use **Admin → Settings → Admins**.

### Member accounts and team sign-in

Members enter at `/login` from the account button in the site header. Login and signup support a password or six-digit code with either email or phone. Google uses the same Supabase Auth project. Members land in `/account` or return to the event where they started. Staff can keep using their existing password at `/admin/login`.

1. Apply the database migrations, including `0003_member_accounts.sql` and `0004_phone_members.sql`, with `npm run db:migrate`. Use the **same Supabase project** for `DATABASE_URL`, `SUPABASE_URL` and Auth.
2. Set the server environment variable `SUPABASE_ANON_KEY` to the project's publishable key or legacy anon key. Set `NEXT_PUBLIC_SITE_URL` to the actual site origin, including the port for local development. Restart Next.js after changing these values.
3. Under Supabase Authentication, enable Email and email confirmation. Choose a six-digit OTP and configure a delivery sender. Include `{{ .Token }}` in both the **Confirm signup** and **Magic Link** email templates. Existing members and first-time members receive their codes through those templates.
4. Enable Phone authentication and phone confirmation, configure an SMS provider and select six-digit codes. The form accepts international numbers with a country code and Indian mobile numbers with ten digits.
5. To enable Google, configure the Google provider and its client credentials in Supabase. Register the Supabase OAuth redirect URI shown by that provider in Google Cloud. In Supabase URL Configuration, set the Site URL and allow the app's exact `/auth/callback` URL for each environment.

The first verified sign-in links a member to the existing customer record with the matching email. Existing bookings and tickets appear in the account. From then on, account reads and profile changes use the linked Auth user UUID. Bookings use the signed-in member’s email when member authentication is configured. Existing private booking links continue to work. The payment and check-in teams use their usual UPI verification and signed ticket codes.

**Enable email-code or Google sign-in for a staff member.** Create their staff account through the existing admin flow. Have them sign in once at `/login`, then verify their identity in both Authentication → Users and the staff directory. Run the following in the Supabase SQL Editor with those two UUIDs. The returned row confirms the link. Their next sign-in at `/login` opens Backstage with the permissions and event assignments of that staff record.

```sql
update public.admin_users as staff
set auth_user_id = identity.id
from auth.users as identity
where staff.id = 'STAFF_RECORD_UUID'::uuid
  and identity.id = 'VERIFIED_AUTH_USER_UUID'::uuid
  and lower(identity.email) = lower(staff.email)
  and identity.email_confirmed_at is not null
  and staff.status = 'active'
returning staff.email, staff.role;
```

To remove staff access immediately, disable the staff record in Settings. To remove only the OTP/Google link, clear its `auth_user_id` and revoke its existing staff sessions. A matching email by itself never grants a staff session.

### Security model

- Every table has Row Level Security **enabled with no policies**, so Supabase's public API (anon key) can read nothing.
- All data access goes through the Next.js server using `DATABASE_URL`. Nothing in the browser talks to the database.
- `audit_logs` is append-only. Database triggers reject UPDATE, DELETE and TRUNCATE, so no admin can edit or remove entries from the app.
- Bookings, payments and tickets are never hard-deleted. They change status instead.

---

## 3. Vercel

Under **Project → Settings → Environment Variables (Production)**, add every variable from `.env.example`. At minimum:

```
NEXT_PUBLIC_SITE_URL      https://your-domain
DATABASE_URL              (pooler URL)
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
TICKET_SIGNING_SECRET
CRON_SECRET
RESEND_API_KEY, EMAIL_FROM   (when email is ready)
```

Redeploy afterwards.

`vercel.json` runs the site in Vercel's Mumbai region (`bom1`), so create the Supabase project in Mumbai (`ap-south-1`) too. If you ever move the database, change `regions` to match; the site is slow when the two are far apart.

`vercel.json` also schedules `/api/cron/expire` once a day. That's the limit on the Hobby plan; Pro allows more often. The job is only a safety net:

- Holds also expire on every booking page, payment page and admin page load.
- The job retries emails that never left the queue.
- It clears old rate-limit rows.

---

## 4. Turning on payments

1. Go to **Admin → Settings → Payments**.
2. Enter the merchant name exactly as it appears in UPI apps, and the UPI ID.
3. Set the hold time. The default is 5 minutes, and the allowed range is 2 to 60.
4. Add a support phone or email.
5. Tick **Accept payments** once the UPI ID and merchant name are set.

Set `NEXT_PUBLIC_SITE_URL` to the public HTTPS origin so phone cameras open the correct receipt page.

Before launch, make a ₹1 test booking with a real UPI app. Check that the amount, merchant name and UPI ID shown in the app match.

---

## 5. Day-to-day operations

### Creating an event

1. Go to **Events → New event** and fill in the details. Set *Booking mode* to **Tickets**, then save the draft.
2. Add ticket categories on the **Tickets** tab: name, price in ₹, capacity, and people admitted per pass.
3. Click **Publish**.
   - Publishing needs a summary, plus at least one active category when the mode is Tickets.
   - You can schedule publication with *Schedule publication*.
4. Optional settings:
   - booking open and close times;
   - max tickets per booking;
   - extra checkout questions (end a question with `*` to make it required);
   - rules, which customers agree to at checkout.

### How a customer pays

1. The customer picks a category and quantity.
   - The **server** calculates the amount and creates a booking ID like `SZN-7KQ2MX`.
   - It holds the seats until the timer ends. Refreshing doesn't restart the timer.
2. The payment page shows a payment-specific UPI QR, mobile payment link, UPI ID, exact amount, countdown and instructions. It also says clearly that paying does **not** confirm the booking.
3. After paying, the customer enters the **UTR** (UPI reference number). A screenshot is optional and is supporting information only.
4. If the timer runs out:
   - the seats are released;
   - the customer can still submit a UTR "for review";
   - the booking is flagged **late payment** for you.

### Verifying a payment

1. Open **Payments**. The default view is the queue, oldest first.
2. Open a payment and find the **UTR and exact amount in your bank or UPI merchant statement**.
3. To accept it, click **Verify payment** and enter the rupee amount received on the statement. The server checks it against the stored total. This:
   - confirms the booking;
   - makes a signed receipt QR available on the booking page and in My Bookings;
   - issues one ticket per pass, each with a unique ID and QR;
   - emails the ticket link if email is connected.
4. To refuse it, click **Reject**, give a reason (the customer sees it), and pick what happens next:
   - **Ask for a corrected UTR:** the seats stay held for 15 more minutes.
   - **Close:** the seats are released.
   - **Money was received:** the booking closes and is marked refund pending.
5. Clicking Verify twice, or in two tabs, never creates duplicate tickets.
6. A late payment can only be verified if seats are still free. Otherwise, reject it with "Money was received" and refund the customer.
7. When a refund is due, use **Mark refunded** on the booking and record the refund reference.

Only **verified** payments count as revenue anywhere in the dashboard.

### Check-in at the door

1. Go to **Check-in** and choose the event.
2. Use **Start camera** to scan, or type the ticket ID (`TKT-XXXX-XXXX`).
3. Each scan shows one of these results:
   - **Admit**
   - **Already used** (with the time and staff member)
   - **Invalid**
   - **Wrong event**
   - **Not paid**
   - **Cancelled**
4. Every attempt is logged.

Check-in Staff only see events they're assigned to. Assign them under **Events → (event) → Staff**.

### Roles

| | Super Admin | Event Manager | Check-in Staff |
|---|---|---|---|
| Overview and charts (booking counts) | ✓ | ✓ | |
| Revenue figures | ✓ | can be granted | |
| Events, tickets, gallery, waitlist | ✓ | ✓ | |
| Bookings: view, cancel, notes | ✓ | ✓ | |
| Payments: view and verify | ✓ | can be granted | can be granted |
| Customers | ✓ | ✓ | |
| CSV export | ✓ | can be granted | |
| Check-in | all events | all events | assigned events |
| Settings, admins | ✓ | | |
| Templates, activity log | ✓ | can be granted | |

Super Admins grant the "can be granted" permissions per admin in Settings → Admins. Permissions are checked on the server for every page, action and download.

### Gallery

1. Go to **Gallery → (event)**.
2. Add media in any of these ways:
   - upload photos (JPG, PNG, WebP or AVIF, up to 8 MB);
   - upload videos (MP4, WebM or MOV, up to 200 MB);
   - add an Instagram reel link;
   - reference an existing `/assets/…` file.
3. New items are drafts. Publish them, then reorder, caption or archive as needed.
4. Only **published** items from **published past** events appear on `/memories`.

The Diwali SZN gallery now comes from this list. Re-add the real photos here; the old placeholder slots don't show any more.

### Waitlist

Customers can join a waitlist when tickets are sold out, or when an event's mode is *Waitlist*. Joining never reserves or promises a ticket. When seats come back, contact people from **Waitlist** and mark them contacted. They then book normally.

---

## 6. Testing

```bash
npm run typecheck
npm run build
```

`npm run test:e2e` runs a 27-step acceptance test in a real browser against a **local** Postgres and a running dev server. It refuses to write to a non-local database. It covers:

- admin sign-in;
- event creation and publishing;
- checkout and the hold timer;
- forged booking links;
- the last-seat race;
- UTR submission and duplicate UTRs;
- expiry and late payment;
- verify, double verify and reject;
- tickets, check-in, roles, gallery, waitlist, CSV export and the audit log.

To run it:

```bash
# Postgres running locally, DATABASE_URL=postgres://postgres@localhost:5432/clubszn in .env.local
npm run db:migrate
ADMIN_PASSWORD=choose-one npm run admin:create -- --email owner@test.local --name "Test Owner"
npm run dev     # in another terminal
E2E_ADMIN_EMAIL=owner@test.local E2E_ADMIN_PASSWORD=choose-one npm run test:e2e
```

---

## 7. Troubleshooting

**Sign-in shows "can't reach its database", or hangs.** Run `npm run db:check` on your PC with the same `DATABASE_URL`. It tells you whether:
- the host is wrong (use the **Transaction pooler** URL on port 6543, not `db.….supabase.co`);
- the password is wrong (a password with symbols like `@ # / ?` breaks the URL; reset it to letters and numbers);
- the tables are missing (run `npm run db:migrate`);
- there's no admin yet (run `npm run admin:create`).

After changing a variable in Vercel, redeploy.

## 8. Known limitations (first version)

- **Payment confirmation is manual.** No gateway is connected, and nothing is auto-verified. The payment module (`src/server/bookings.ts`) keeps verification in one function (`verifyPayment`). A gateway webhook (for example Razorpay) can call it later instead of an admin.
- **WhatsApp isn't connected.** Messages are logged as skipped.
- **Email** needs Resend credentials and a verified domain.
- **Video uploads go straight to Supabase Storage.** The type is restricted when the upload URL is created, but the file contents aren't inspected server-side the way images are.
- **Old Diwali photos aren't imported.** Photos under `public/assets/events/diwali-szn/images/` aren't added to the gallery automatically. Add them from the admin so nothing fake appears.
