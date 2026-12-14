# CLUB SZN security checklist for Phase 3

Reviewed on 14 December 2026 against the local feature branch, starting at `e8bd73b`.
The review covered guest checkout, manual UPI payments, staff administration, storage and the production build.
It did not use customer data, send real messages or change a hosted environment.

**PASS** means the named application control was confirmed by source inspection or a local test.
**FAIL** means a required guarantee is missing. **N/A** identifies inactive or external functionality.
**NEEDS-CHECK** marks a deployment or provider decision still open. All short file paths below are relative to `src` unless otherwise stated.

## Authentication and sessions

| Control | Result | Evidence |
|---|---|---|
| Session cookie, storage and expiry | PASS | `server/auth.ts:10–65` sets a host-only `__Host-` cookie in production with Secure, HttpOnly, SameSite=Lax and path /. PostgreSQL stores SHA-256 of the random token. The request-scoped lookup checks revocation, active status and expiry and caps 12-hour renewals at seven days from creation. |
| Logout, password change, password reset | PASS | `server/auth.ts:40` revokes the presented session. `app/admin/actions/auth.ts:95–130` revokes all sessions on reset and other sessions on change. `server/passwords.ts` stores a hash for 60 minutes. The reset transaction consumes an unused and unexpired row conditionally. |
| Reset acknowledgement and timing | PASS | `62f4b20` moved lookup, mail and audit to Next's [after callback](https://nextjs.org/docs/app/api-reference/functions/after). Both valid addresses follow the same response path, including IP throttling. The browser test observed identical messages and delivery only to the active test admin. The first run measured 116 ms for the unknown address and 57 ms for the active one. Latency varies by environment and request. |
| Member routes | PASS | `app/(auth)/login`, `app/(auth)/auth/callback` and `app/(account)/account/[[...section]]` redirect to events. The guest navigation test passes. The production server-action manifest has 35 exports and excludes authenticate, saveProfile and memberSignOut. |
| Member OAuth and customer linking | N/A | Disabled. `lib/member-auth.ts` limits return paths to local account and event routes. Dormant `server/member-auth.ts:60` can link an unclaimed customer by verified email. Before reactivation, review ownership of historical guest bookings and explicitly approve any linking policy. |

## Authorization

| Control | Result | Evidence |
|---|---|---|
| Admin actions accepting identifiers | PASS | `app/admin/actions/events.ts` validates event, category and assignment UUIDs. Categories are scoped to their event. `bookings.ts` validates payment, booking and note IDs and checks payment verification, booking management or the note permission. Refunds also require payment visibility. `ops.ts` checks scan, waitlist and gallery permissions. `settings.ts` checks admin IDs, site slots and existing template keys. Management permissions are global for their area. |
| Assigned event boundary | PASS | `app/admin/(panel)/checkin/[eventId]/page.tsx`, `app/admin/actions/ops.ts:17` and `server/checkin.ts:30` enforce permission and event assignment before ticket access. `d256268` limits responses for other events. `0ab1c69` scopes the recent list's ticket join and masks wrong-event codes, including historical entries. |
| Admin roles and grants | PASS | `lib/permissions.ts` limits grants and reserves admin management to Super Admins. `app/admin/actions/settings.ts:159–221` enforces role and status values, disallows self-removal and locks active supervisors in order before checking the actor and last-supervisor rule. `5883396` includes a manual concurrency check in `docs/ADMIN_SETUP.md`. The simultaneous role-change scenario received a source review only. |
| Notes | PASS | `app/admin/actions/bookings.ts:60` limits the entity type to four choices. Booking, customer and waitlist notes use the corresponding management permission. Payment notes use the site's payment write permission, `payments.verify`. In `d40847e`, read-only viewers retain existing notes without the editor. |
| Exports | PASS | `app/api/admin/export/[kind]/route.ts` requires both dataset access and `data.export`. Queries bind values and select fixed sort fragments. Successful exports record filters, row count and actor. Browser steps 22 and 25 check refusal and audit. |
| Booking, tickets, receipts, payment | PASS | `server/bookings.ts:254–304` compares the stored digest using `safeEqual` and omits the digest from the return value. Payment checks ownership again under a row lock. Receipt lookup checks a UUID and constant-time signature match first. Invalid links show a generic not-found screen. The local production missing-booking response streamed HTTP 200 with the not-found fallback and no payment UI. The access test checks the rendered content as well as the status. |

## Data handling

| Control | Result | Evidence |
|---|---|---|
| Database queries | PASS | No `sql.unsafe` calls under `src/`. `server/queries.ts:70,152`, `queries2.ts:25` and `app/admin/actions/ops.ts:133` select fixed SQL fragments. Analytics uses tagged queries. The migration runner separately executes checked-in SQL files. |
| HTML, QR and URLs | PASS | The two raw HTML sites are the encoded event JSON-LD and server QR SVG generated from `signTicket(t.code)`. `server/validators.ts:16–29` checks site paths or HTTPS for media and HTTPS for links. Event fields use those validators. Gallery reels use an Instagram HTTPS pattern in `app/admin/actions/ops.ts:84`. |
| Email | PASS | `server/notify.ts:107–166` escapes body, heading and ticket content for HTML. `2e8a680` removes line breaks from saved subjects and again after substitution at delivery. A local mailbox test checks the resulting single-line header. |
| CSV | PASS | All four export branches use `server/queries.ts:97` to quote cells and prefix leading spreadsheet formula characters. |

## Booking and abuse controls

| Control | Result | Evidence |
|---|---|---|
| Pricing and inventory | PASS | `server/bookings.ts:117–211` checks publication, booking window, quantity, event ownership and active category. Category price comes from PostgreSQL. The reservation update tests remaining capacity. `db/migrations/0001_platform.sql:132,194` enforces inventory and amount arithmetic. |
| Concurrent operations | PASS | Booking and payment locks, conditional stock updates and unique indexes in `0001_platform.sql:240–248,278` restrict live UTR reuse, duplicate verification and repeated admission. Browser steps 12–20 cover duplicate UTRs, a concurrent final-seat race, repeated verification and late review. A late confirmation must reacquire seats. Rejected, failed and expired references are excluded from the live UTR index. |
| OTP | PASS | `server/checkout-verification.ts:17–62` binds email, event, random challenge, expiry and six-digit code with HMAC. Six attempts per challenge in ten minutes, twelve sends per IP in ten minutes and one per email per minute. `bookings.idempotency_key` is unique and uses the verified challenge ID. |
| Entry | PASS | `d256268` requires signatures for camera scans. Authorized staff retain manual ID entry. The server limits each staff account to 120 checks per minute, logs outcomes and records the admission method. A client-supplied manual flag never grants staff access. The scanner test uses synthetic video. |
| Cron | PASS | `app/api/cron/expire/route.ts:16–32` checks configuration and compares the bearer value with `safeEqual`. An unauthenticated local production request returned 401. Daily schedule is in `vercel.json`. |
| Public request limits | PASS | `server/bookings.ts:120` allows eight booking attempts per ten minutes per IP before OTP verification. Payment allows ten per ten minutes before parsing. `server/waitlist.ts:24` allows six per ten minutes. Email and challenge keys are behind IP limits. Cron deletes rate windows older than one day. Many distinct IPs can still grow the table between cleanups. |
| Contact endpoint | N/A / NEEDS-CHECK | `features/contact/service.ts` posts to an optional external endpoint. There is no local contact handler. Verify throttling at the receiving service before enabling it. |
| Body size | PASS | The installed Next guide documents the default 1 MB Server Action limit. `6a3a23a` adds byte counting before multipart parsing, including when a size header is absent or incorrect. Payment allows 5 MB plus 64 KB form overhead and checks the file separately. The small admin upload route caps files at 4 MB. Host limits can be lower. |

## Uploads and storage

| Control | Result | Evidence |
|---|---|---|
| Signing and confirmation | PASS for completed uploads | `app/api/admin/uploads/folders.ts` maps folders to permissions. Signing and confirmation both authorize. The server generates the path. `c91e444` checks total stored size from the range response or file metadata and reads a bounded prefix. Confirmation checks image signatures and extensions or gallery video signatures. Failed size or format checks request deletion. SVG and HTML are outside the accepted formats. Gallery and site images retain the 25 MB limit, other images 20 MB and gallery videos 200 MB. |
| Storage enforcement before confirmation | NEEDS-CHECK | Signed uploads go directly to the media bucket. The application cannot guarantee that every client completes confirmation. Verify bucket MIME and size restrictions and clean up abandoned objects. A signature check on a prefix does not validate every byte in a media file. |
| Overwrite and bucket selection | PASS in code / NEEDS-CHECK on Supabase | `server/storage.ts` issues signed uploads for the public bucket only, requests overwrite disabled on signing and PUT, and uses exclusive creation locally. The local repeat write returned 409. `scripts/storage-metadata.test.mjs` checks request headers and size handling with simulated responses. Live policies remain unverified. |
| Payment evidence | PASS in code / NEEDS-CHECK on Supabase | `app/api/booking/[code]/payment/route.ts` verifies booking access before storing a screenshot privately. `app/api/admin/payments/[id]/screenshot/route.ts` requires `payments.view` and a UUID. Responses use private no-store, nosniff and a default-deny content policy. The application does not generate a public screenshot link. |
| Development storage | PASS | With production mode and no storage credentials the local media GET and upload PUT both returned 404. `server/storage.ts:37` disables the local driver in production. |

## Dependencies and configuration

| Control | Result | Evidence |
|---|---|---|
| Git history | PASS for the scanned refs | Gitleaks 8.30.1 ran locally with full redaction and all available refs in the non-shallow checkout. Including merge diffs, the baseline scan reported 46 commits and zero matches. A clean scan does not cover secrets shared in messages, ignored files or unreachable commits. |
| Browser secrets | PASS for the checked build | The local environment name check found only expected public names. Static browser build output was checked for service-role, signing, Gmail password, database URL and cron variable names. No matching markers. The isolated builds had no live secrets. Repeat on the deployed artifact. |
| Dependencies | PASS locally | `c26353e` pins Next 16.5.1 and retains Nodemailer 10.6.6. Both match the lockfile. The final `npm audit --omit=dev` reported zero known vulnerabilities. Dependabot checks npm and GitHub Actions weekly. The read-only workflow runs audit and unit tests on pull requests, pushes to main, on schedule and manually. CI has not run on GitHub for this branch. |
| Production credentials | PASS for local checks | `8b3b5de` checks each operation's required configuration. The database URL needs a PostgreSQL scheme, host, user and password of at least 12 characters. Signing requires 32 characters and cron 16. Obvious placeholders and fewer than eight distinct characters are rejected in production. The development signing fallback cannot run there. These are format checks only. |
| Error handling | PASS for inspected paths | `server/errors.ts` maps known errors to client-safe results and uses generic text for unexpected failures. The shared `components/ui/ErrorScreen.tsx` displays a reference digest without the SQL query, database record IDs or a stack trace. Restrict provider log access. |

## Local verification results

The final snapshot passed TypeScript, the production build, 38 of 38 browser checks and nine of nine unit checks. It passed the cross-event history regression, QR and booking compatibility tests, OTP delivery to the local mailbox, UPI review, inventory, role and gallery tests. No live integration was exercised. The dependency workflow and Dependabot YAML parsed locally.

## Reproducing local checks

- Use Node 24 and run `node --test scripts/*.test.mjs`. Storage tests use synthetic provider responses.
- Run `npm run typecheck`, `npm run build` and `npm audit --omit=dev`.
- Follow the isolated Postgres and simulated SMTP instructions in [Admin setup](ADMIN_SETUP.md) before running `npm run test:e2e`. The suite creates test data and changes local settings. Use a disposable database.
- With Gitleaks installed, run `gitleaks git --log-opts="--all -m" --redact=100 --no-banner .` in a full local clone. Review any results privately.

## Owner checks before release

All hosted settings below are **NEEDS-CHECK**. No provider settings, passwords or database records were changed by this review.

- [ ] Rotate the database password previously shared in chat if it is still active. Update the local and Vercel database URLs together, redeploy and confirm connectivity. Preserve the separate ticket-signing secret for existing booking links and QRs.
- [ ] In [Supabase](https://supabase.com/docs/guides/platform/going-into-prod), verify RLS on every public table. `0001_platform.sql:399–408` enables it on application tables and `scripts/db-migrate.mjs` enables it for `schema_migrations`. Check the actual project for drift.
- [ ] Confirm the screenshot bucket is private and only intended website media is public. Review policies for both buckets on `storage.objects`, including grants to public, anonymous and authenticated roles. Confirm no unintended direct writes or private reads. Check [bucket limits](https://supabase.com/docs/guides/storage/buckets/fundamentals), signed-upload size reporting and overwrite behavior using disposable media in a preview project.
- [ ] Disable the Supabase Data API if unused or restrict exposed schemas and roles. Verify SSL enforcement, strong credentials, account 2FA and backups or point-in-time recovery. Test restoration in isolation.
- [ ] In [Vercel deployment protection](https://vercel.com/docs/deployment-protection), protect previews with authentication. Use separate preview credentials and production-only scope for production secrets. Require team 2FA and verify system environment variables are enabled for trusted client IP selection.
- [ ] Review Vercel firewall rate rules and challenge options for login and OTP, plus throttling on the optional external contact endpoint. Check cron execution and rate-table cleanup.
- [ ] Test the real storage, Instagram, phone camera, ticket delivery and a successful booking on a protected preview. Check CSP reports before moving beyond report-only. Check forwarding headers and signed storage responses with the actual provider.
- [ ] Use a dedicated Gmail sender with 2-Step Verification and an app password. If a custom sending domain is introduced, configure SPF and DKIM.
- [ ] When a custom domain is added, enable registrar lock and 2FA, review CAA, and verify HTTPS for every subdomain before considering HSTS preload submission.

## Remaining decisions

Mandatory admin 2FA remains deferred to preserve the existing sign-in flow. Payment verification still requires staff to match the amount and reference against the receiving UPI account. Private booking URLs remain bearer links without a separate expiry. Protect those links and restrict access to logs and mailboxes. Do not interpret local tests as evidence of hosted configuration.
