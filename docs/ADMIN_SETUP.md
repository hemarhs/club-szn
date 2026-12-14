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
| Club Gmail account with 2-Step Verification | `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Checkout codes, booking updates, QR tickets and admin password resets. |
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

### Verified database connections and SSL rollout

The website, migrations, admin creation and database checks share
`src/server/database-tls.mjs`. For standard Supabase pooler and direct database
hosts, this module includes the public Supabase Root 2021 CA and requests
certificate and hostname verification. The public certificate expires on
26 April 2031. Replace it and update the fingerprint test before expiry or
when Supabase rotates its CA. No file from a developer's computer is needed
on Vercel. Remote databases on other hosts use Node's normal trust store.
Local PostgreSQL on a loopback address can still run without TLS.

1. Run `node --test scripts/database-tls.test.mjs` and check connectivity with
   `npm run db:check`. Avoid sharing diagnostic output containing connection details.
2. Use a protected preview with its own test database to check staff sign-in,
   guest checkout and the booking page. Deploy the reviewed revision to production.
   Confirm the active deployment's commit and verify staff sign-in and event data
   before changing database settings. Check that other database clients also use TLS.
3. Schedule a quiet period outside ticket sales and check-in. In Supabase under
   **Database → Settings → SSL configuration**, turn on **Enforce SSL on incoming
   connections** and save. [Supabase's SSL enforcement guide](https://supabase.com/docs/guides/platform/ssl-enforcement)
   explains why changing the switch disconnects shared pooler sessions.
4. Check a fresh admin sign-in and event data again after reconnection. If a
   certificate check fails, confirm the project hostname and CA against Database
   Settings. Keep verification enabled and correct the affected client. Leave
   network restrictions and pool size unchanged for this rollout.

### Guest checkout and Gmail

Staff sign in at `/admin/login`. Guests select **Buy tickets** on an event, enter their name, phone, email and Instagram username, and verify the email with a six-digit code. The code expires after ten minutes. Verification starts the reservation. Staff confirm the full UPI payment before the website displays each ticket ID and signed QR and emails them to that booking’s verified address.

1. Enable 2-Step Verification on the club Gmail account and create a [Google app password](https://myaccount.google.com/apppasswords) for CLUB SZN.
2. Set `GMAIL_USER` to the full Gmail address and `GMAIL_APP_PASSWORD` to the generated password in `.env.local` and in Vercel. The app uses the authenticated address for both sending and replies.
3. Set `NEXT_PUBLIC_SITE_URL` to the public site URL, including `https://`. A Vercel URL works. Restart the local server and redeploy Vercel after changes.
4. Enable email in Admin Settings and the **Payment verified** template in Notifications. Both are required for guest checkout.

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
GMAIL_USER
GMAIL_APP_PASSWORD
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
   - emails the ticket link, ticket IDs and QR codes.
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
| Site images, settings, admins | ✓ | | |
| Templates, activity log | ✓ | can be granted | |

Super Admins grant the "can be granted" permissions per admin in Settings → Admins. Permissions are checked on the server for every page, action and download.

### Site images

Sign in as a Super Admin and open **Manage → Site images** (`/admin/site-images`). Each card names its location on Home or About. The three experience previews appear when visitors hover over a format on desktop.

1. Choose a JPG, PNG, WebP or AVIF up to 25 MB. The suggested aspect ratio helps keep important details in frame.
2. Adjust the horizontal and vertical position. The previews show how the same photo is cropped across different screen shapes. Add a short description for screen readers.
3. Select **Save photo** on that card. Open **View Home** or **View About** to check the result. No redeploy is needed after saving.
4. To restore the default artwork, select **Remove** and **Confirm removal**. This removes the assignment and leaves the file in storage.

Use **Settings → Brand** for the shared logo, **Events** for event covers and posters, and **Gallery** for event albums and Memories.

### Homepage Memories badge

Open **Gallery → Homepage Memories badge**. Choose a published past event and select **Save badge**. The homepage shows **Event name — Memories** and links to its gallery. Choose **Hide badge** to remove it. The badge starts hidden and stays hidden while its selected event is unpublished, scheduled for later, upcoming or still running. Use **Events → Display** separately to feature events in the carousel.

### Gallery

1. Go to **Gallery → (event)**.
2. Add media in any of these ways:
   - upload photos (JPG, PNG, WebP or AVIF, up to 25 MB);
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

`npm run test:e2e` runs an acceptance test in a real browser against a **local** Postgres and a running dev server. It refuses to write to a non-local database. It covers:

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
# In both terminals export the same local DATABASE_URL and a private test mailbox directory.
export E2E_MAIL_DIR=/path/to/empty/test/mailbox
# Set TICKET_SIGNING_SECRET to a test secret of at least 32 characters.
# Run the dev server from the project root with SMTP intercepted.
GMAIL_USER=club.test@gmail.com GMAIL_APP_PASSWORD=e2e-test-only-01 NODE_OPTIONS="--import=./scripts/e2e-mail.mjs" npm run dev
# In the second terminal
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
- **Email** uses the sending quota of the configured Gmail account.
- **Video uploads go straight to Supabase Storage.** The type is restricted when the upload URL is created, but the file contents aren't inspected server-side the way images are.
- **Old Diwali photos aren't imported.** Photos under `public/assets/events/diwali-szn/images/` aren't added to the gallery automatically. Add them from the admin so nothing fake appears.

### Rate limits and hosting

On Vercel keep system environment variables enabled so the app sees `VERCEL=1`.
Other hosts share a single "unknown" IP bucket unless `TRUST_REAL_IP=1`.
Only enable that option behind a proxy that overwrites X-Real-IP with one
client address and blocks direct access to the origin.

### Signing key rollout

Keep the existing TICKET_SIGNING_SECRET unchanged on every instance. New
bookings, tickets, receipts, checkout codes and local uploads use separate HKDF
keys. Old ticket and receipt QRs still verify. Rebuilding a booking link checks
its stored hash so resends retain the original URL. Outstanding email codes
and local uploads from before rollout may require a resend or retry.
The master secret still controls every purpose. Changing it requires a planned
migration of existing links and tickets.

Run `node --test scripts/client-ip.test.mjs scripts/signing.test.mjs` on Node 24
to check host selection and compatibility with previously issued links.

### Content Security Policy rollout

The default is report-only. Inspect browser console violations on a Vercel
preview, including public pages, checkout, receipt and ticket links, admin
login and recovery, gallery, upload and check-in. Confirm images, an actual
Instagram reel, the phone camera and a signed Supabase upload work.
The policy uses the HTTPS origins of SUPABASE_URL and NEXT_PUBLIC_CONTACT_ENDPOINT.
For additional external media, set CSP_MEDIA_ORIGINS to a comma-separated
list of trusted HTTPS origins. Only include hosts you use.

Set `CSP_MODE=enforce` on the preview and redeploy. Repeat the checks before
enabling enforcement in production. To return to reporting, remove the setting
and redeploy. Keep HTML dynamic so framework scripts and the response policy
share the same per-request nonce. HSTS covers subdomains, so serve them all
over HTTPS before using a custom domain.

### Local permission checks

In a disposable database, use two test Super Admin accounts. Confirm each
can update a test event manager, and that neither can disable their own
access. If each updates the other's role at the same time, at least one
active Super Admin must remain. Check the activity log for the saved change.

Open a test payment as a payment verifier and add a note. A second staff
account with only payments.view should see the note without an editor.
Payment notes require payments.verify, the payment write permission.

### Production configuration checks

Use a random database password of at least 12 characters, a separate random
signing secret of at least 32 characters and a random cron secret of at least
16 characters. Production rejects obvious placeholders and credentials with
fewer than eight distinct characters. Each affected operation stops when its
required credential is unavailable. A format check cannot measure randomness.
Never rotate a working ticket secret without planning how to handle old links.
