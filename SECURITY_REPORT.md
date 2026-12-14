# CLUB SZN security review

14 December 2026 · `feature/upi-payment-receipts` · application snapshot `346c73b`

## Executive summary

- The most important code fix prevents saved event text from being interpreted as script on public event pages.
- Staff permissions, check-in privacy, upload limits, signing keys and login throttling were tightened. Guest checkout and manual UPI review remain in place.
- Privileged staff still sign in with a password alone. Mandatory two-factor authentication needs a separate rollout decision.
- Local checks passed with synthetic data. Hosted storage rules, proxy behavior and real message delivery still need owner verification.
- Before release, rotate the previously shared database password if still active, secure previews and check the browser policy on a protected deployment.

## Scope and interpretation

This report covers the public site, guest bookings and tickets, staff panel, API routes and scheduled expiry job. The report itself changes documentation only. Tests used local PostgreSQL, captured SMTP messages and simulated provider responses. They did not access live customer records or change hosted settings.

**CONFIRMED** describes a condition traced in the reviewed code or observed locally, including historical issues now fixed. **NEEDS-CHECK** identifies a remaining dependency on the deployment. The fix and commit columns show remediation separately. Severity estimates consider the access required, interaction, likelihood and potential loss of confidentiality, integrity or availability before remediation. They are qualitative, without numeric CVSS scores. File references use the current tree. The proof column gives local regression steps using disposable fixtures. Browser checks refer to `npm run test:e2e` as described below.

## Phase 1 entry points and authorization

### Pages

Routes in a row share a requirement. The staff layout calls `requirePage()` to validate an active session. Named permissions below are additional server checks. In total the app contains 37 page files.

| Page routes | Access and server checks |
|---|---|
| `/`, `/about`, `/contact` | Public. The optional contact submission goes to a separately configured service. |
| `/events`, `/events/[slug]`, `/memories`, `/memories/[slug]` | Public event and gallery views. |
| `/events/[slug]/checkout` | Public guest form. Booking creation verifies the email code and event eligibility on the server. |
| `/booking/[code]`, `/booking/[code]/tickets` | Private booking link with the matching `k` token. Ticket availability also depends on booking state. |
| `/receipt/[id]` | Payment UUID and valid `s` signature. Only verified payments in eligible states render. |
| `/login`, `/account/[[...section]]` | Public redirects to events. Member access is disabled. |
| `/admin/login`, `/admin/forgot-password`, `/admin/reset-password` | Public forms. Login checks credentials. Password reset requires a valid one-time token. |
| `/admin` | Staff with `dashboard.view`. Other staff are redirected to check-in. |
| `/admin/account`, `/admin/denied` | Any active staff session. |
| `/admin/activity` | `audit.view` |
| `/admin/bookings`, `/admin/bookings/[id]` | `bookings.view`. Management and payment operations have separate checks. |
| `/admin/checkin`, `/admin/checkin/[eventId]` | `checkin.scan`. Access is limited to assigned events unless the role has `checkin.all_events`. |
| `/admin/customers`, `/admin/customers/[id]` | `customers.view` |
| `/admin/events`, `/admin/events/new`, `/admin/events/[id]` | `events.manage`. Finance and staffing sections additionally use `finance.view` and `admins.manage` respectively. |
| `/admin/gallery`, `/admin/gallery/[eventId]` | `gallery.manage` |
| `/admin/notifications` | `dashboard.view` for alerts, `notifications.manage` for the templates and log tabs. |
| `/admin/payments`, `/admin/payments/[id]` | `payments.view`. Payment decisions require `payments.verify`. |
| `/admin/settings`, `/admin/site-images` | `settings.manage`. Staff administration actions require `admins.manage`. |
| `/admin/waitlist` | `waitlist.manage` |

### Route handlers and proxy

Upload permissions come from `src/app/api/admin/uploads/folders.ts`. Events require `events.manage`, gallery requires `gallery.manage`, and merchant, brand and site require `settings.manage`.

| Handler | Access and server checks |
|---|---|
| GET `/api/admin/export/[kind]` | Staff with `data.export` plus `bookings.view`, `payments.view`, `customers.view` or `waitlist.manage` for the corresponding dataset. |
| GET `/api/admin/payments/[id]/screenshot` | Staff with `payments.view`. Reads the private object for a validated payment ID. |
| POST `/api/admin/uploads` | Staff session before parsing, then the folder permission. |
| POST `/api/admin/uploads/sign`, POST `/api/admin/uploads/confirm` | Each checks the staff folder permission independently. The direct upload uses a signed URL for public media. |
| PUT `/api/admin/uploads/local` | Local driver only, staff folder permission and unexpired signed path. Disabled in production. |
| POST `/api/booking/[code]/payment` | Guest booking token in the form field `k`. Access is checked before screenshot storage and again during submission. |
| GET `/api/cron/expire` | Configured cron bearer secret with constant-time comparison. |
| GET `/api/media/[...path]` | Public local media only. Disabled in production. |
| GET `/auth/callback` | Public redirect to events. Member OAuth is inactive. |
| `src/proxy.ts` | Page requests receive a fresh nonce. Staff routes outside the three public forms redirect if no staff cookie is present. Actual session and permission checks run in server code. The matcher excludes API routes, Next internals, assets and listed metadata paths. |

### Server actions

The production manifest contains 35 actions. Module paths in the first column are relative to `src/app/admin/actions` or the named feature directory under `src/features`.

| Module | Exports | Required access |
|---|---|---|
| booking/actions.ts | `requestCheckoutCodeAction`, `joinWaitlistAction` | Public with validation and throttling. |
| booking/actions.ts | `startBookingAction` | Guest with a valid email challenge for the event. |
| auth.ts | `loginAction`, `forgotPasswordAction` | Public and throttled. Only valid active staff credentials create a session. |
| auth.ts | `resetPasswordAction` | Single-use, unexpired reset token. |
| auth.ts | `logoutAction` | Only the current session can be revoked here. Clears the cookie even if no session remains. |
| auth.ts | `changePasswordAction` | Active staff session and current password. |
| events.ts | `saveEventAction`, `setEventStatusAction`, `deleteEventAction`, `saveCategoryAction` | `events.manage` |
| events.ts | `assignStaffAction` | `admins.manage` |
| bookings.ts | `verifyPaymentAction`, `rejectPaymentAction` | `payments.verify` |
| bookings.ts | `cancelBookingAction`, `resendConfirmationAction` | `bookings.manage` |
| bookings.ts | `markRefundedAction` | `bookings.manage` and `payments.view` |
| bookings.ts | `addNoteAction` | Booking, customer, payment and waitlist notes require `bookings.manage`, `customers.manage`, `payments.verify` and `waitlist.manage` respectively. |
| ops.ts | `scanTicketAction` | `checkin.scan` and event access. |
| ops.ts | `setWaitlistStatusAction` | `waitlist.manage` |
| ops.ts | `saveHomepageMemoriesAction`, `addMediaAction`, `updateMediaAction`, `publishAllMediaAction` | `gallery.manage` |
| settings.ts | `savePaymentSettingsAction`, `saveBrandSettingsAction`, `saveSiteImageAction`, `saveEventDefaultsAction`, `saveSystemSettingsAction` | `settings.manage` |
| settings.ts | `createAdminAction`, `updateAdminAction`, `adminResetLinkAction` | `admins.manage` |
| settings.ts | `saveTemplateAction` | `notifications.manage` |
| settings.ts | `markAlertsReadAction` | `dashboard.view` |
| member/auth-actions.ts | `authenticate` | Inactive, absent from the manifest. Would initiate public member authentication. |
| member/profile-actions.ts | `saveProfile`, `memberSignOut` | Inactive, absent from the manifest. Would require member identity for profile changes and sign out the current member locally. |

All active staff business actions and admin APIs checked here call server authorization. Login, recovery and logout handle their own credential, token or current-session checks. The incorrect payment-note permission was corrected in P3-04. The proxy cookie check alone grants no data access.

### Data flows

| Destination | Sources and handling |
|---|---|
| Raw HTML and scripts | Event title, venue and description pass through `src/lib/safeJsonLd.ts:2` before the JSON-LD script in `src/app/(site)/events/[slug]/page.tsx:91`. The ticket page inserts server-generated QR SVG for a signed code at `src/app/(site)/booking/[code]/tickets/page.tsx:107`. These are the two raw HTML insertions. `src/components/gallery/InstagramReel.tsx:25` loads a fixed external script for embeds. |
| Links and media | Event slugs, media, logos, site images, contact details, booking links, payment QR images, UPI links, admin filters and record identifiers appear in attributes. `src/server/validators.ts:16–29` handles media and web URLs. Gallery actions separately constrain reel links. HTTPS alone does not establish site ownership. Review third-party media origins before enforcing CSP. |
| Email | Staff templates, customer data, recovery URLs and ticket images pass through `src/server/notify.ts:48,107–166,175,211`. Template text is escaped for HTML. Subjects are normalized after substitution. |
| CSV | The four datasets in `src/app/api/admin/export/[kind]/route.ts` go through the shared CSV formatter at `src/server/queries.ts:97` before download. |
| SQL | Guest and staff inputs enter tagged PostgreSQL queries in the business functions, routes, actions and panel pages. Dynamic ordering uses fixed query fragments. The database migration runner processes repository SQL separately. |
| Files and object paths | `src/server/storage.ts` builds public and private object paths and local file paths for development. Upload and media routes check folder, path or signature as applicable. Screenshot paths come from the payment record. |
| Network requests | The browser sends contact data to the configured endpoint, payment details to the local booking route, and media to the signed upload destination. The storage adapter uses the configured Supabase base and bucket names. Email transport targets Gmail. The index below lists explicit fetch sites. |

## Findings

| ID | Title | Severity and rationale | Status | File:line | Proof of concept or local regression steps | Impact | Fix | Fixed in commit |
|---|---|---|---|---|---|---|---|---|
| F1 | Stored script risk in event metadata | High · event editor access and a page view could affect a privileged visitor | CONFIRMED | `src/app/(site)/events/[slug]/page.tsx:91`, `src/lib/safeJsonLd.ts:2` | Run the structured-data browser check at `scripts/e2e.mjs:387`. Verify a single JSON-LD block and unchanged title. | Script execution on the site origin. | Encode HTML delimiters and Unicode separators during serialization. | `13cf513` |
| F2 | Incomplete browser protections | Medium · site-wide exposure with browser and network prerequisites | CONFIRMED | `next.config.ts:24`, `src/proxy.ts:39` | Run the nonce test at `scripts/e2e.mjs:184` and compare the four header captures below. | Reduced protection against framing, insecure navigation and unauthorized scripts. | Added DENY, HSTS and a per-request report-only policy. Enforcement remains open pending preview checks. | `e8bd73b` for initial rollout |
| F3 | Staff sign-in has one factor | High · a compromised privileged password could allow financial decisions | CONFIRMED | `src/app/admin/actions/auth.ts:16–47` | Sign in locally as the test supervisor and observe the transition to the dashboard without an additional challenge. | Unauthorized payment approval or changes to staff access. | Deferred to preserve the existing sign-in flow. Plan mandatory TOTP for privileged roles with encrypted enrollment, recovery, throttling and audit. | Open |
| F4 | Account lockout affected legitimate staff | Medium · remote availability impact with a known address | CONFIRMED | `src/app/admin/actions/auth.ts:20–44` | Run the browser check for throttling by email and address. Confirm a separate legitimate test client can sign in. | Prevented staff access to operations. | Limit by IP and email pair, retain IP and wider account caps, clear the pair after success. | `fcd79ce` |
| F5 | Shared signing key across purposes | Low · additional key exposure required | CONFIRMED | `src/server/crypto.ts:81–114` | Run `node --test scripts/signing.test.mjs`. Verify distinct keys and compatibility with older booking and QR fixtures. | A single signing key was used across unrelated functions. | Derive purpose-specific keys with HKDF. Retain legacy validation for issued links and QRs. Protect the root secret. | `95d7c06` |
| F6 | Client IP trust depends on the proxy | Medium · network configuration determines the effectiveness of public limits | NEEDS-CHECK | `src/server/client-ip.ts:3`, `src/server/request.ts:6` | Run `node --test scripts/client-ip.test.mjs`. Confirm the deployment's trusted proxy settings before launch. | Lost or misattributed rate limits. | Use host-specific header selection, explicit opt-in elsewhere and a shared unknown fallback. Validate real traffic attribution privately. | `b4ce9b7` for code |
| P3-01 | Password recovery response depended on mail work | Low · timing could reveal account membership | CONFIRMED | `src/app/admin/actions/auth.ts:68` | Run the recovery browser check with one active and one unused test address. Compare acknowledgements and captured mail. | Account privacy and response latency. | Defer lookup, mail and audit work until after the response. | `62f4b20` |
| P3-02 | Check-in did not distinguish camera and manual entry sufficiently | Medium · staff access required, admission integrity affected | CONFIRMED | `src/server/checkin.ts:30,96` | Run browser step 20 with the synthetic scanner. Verify a signed ticket admits once and a repeat is refused. | Unreliable admission records and unnecessary disclosure across events. | Require signed scans, restrict event access, log the method and throttle checks per staff account. | `d256268` |
| P3-03 | Simultaneous supervisor edits | Medium · two privileged sessions and overlapping updates required | CONFIRMED | `src/app/admin/actions/settings.ts:193–210` | Follow the two-supervisor check at `docs/ADMIN_SETUP.md:329`. Verify one active supervisor remains. Source review only for this race. | Loss of all active supervisors. | Lock supervisors in a stable order and recheck the actor and remaining supervisor count within the transaction. | `5883396` |
| P3-04 | Read-only payment access allowed note writes | Medium · staff role required, limited integrity impact | CONFIRMED | `src/app/admin/actions/bookings.ts:63` | Follow `docs/ADMIN_SETUP.md:335`. Compare the verifier's editor and the viewer's read-only note, then inspect the action permission. | Unapproved alterations to payment records. | Require `payments.verify` for payment notes. | `d40847e` |
| P3-05 | Multiline email subjects | Low · template or substituted text affected outgoing metadata | CONFIRMED | `src/server/notify.ts:160` | Run the mailbox check at `scripts/e2e.mjs:234` and verify one subject line. | Ambiguous message formatting. | Normalize on save and at delivery after interpolation. | `2e8a680` |
| P3-06 | Multipart parsing and payment upload order | Medium · public submissions consumed server and storage resources | CONFIRMED | `src/server/bounded-body.ts:4`, `src/app/api/booking/[code]/payment/route.ts:20` | Run `node --test scripts/bounded-body.test.mjs` and browser steps 8 and 10. Trace the access check before private storage. | Avoidable memory or storage consumption. | Count bytes before parsing, throttle early and check booking ownership before writing evidence. | `6a3a23a` |
| P3-07 | Stored size, file type and overwrite checks | Medium · authorized upload required, storage integrity affected | CONFIRMED | `src/server/storage.ts:86,110`, `src/app/api/admin/uploads/confirm/route.ts:21` | Run `node --test scripts/storage-metadata.test.mjs` and the site photo browser check. Verify the stored size and no-overwrite settings. | Unexpected objects or replacement of existing files. | Validate stored size and format, request deletion of invalid uploads and use exclusive local writes. Provider policies still require review. | `c91e444`, tests `fa476f7` |
| P3-08 | Production configuration did not consistently reject weak defaults | High · misconfiguration could affect several privileged operations | CONFIRMED | `src/server/production-config.ts:3` | Run `node --test scripts/production-config.test.mjs`. Verify rejection of test placeholders in production mode. | Weak signing, cron or database protection. | Stop affected operations when credentials fail checks. Provision high-entropy values separately. | `8b3b5de` |
| P3-09 | Dependency monitoring and reproducibility | Info · maintenance gap without a demonstrated compromise | CONFIRMED | `package.json:21–22`, `.github/dependabot.yml:1` | Compare pins with the lockfile, run `npm audit --omit=dev` and inspect the workflow triggers. | Future advisories could be missed. | Pin the reviewed versions and add scheduled dependency updates, audit and unit checks. | `c26353e` |
| P3-10 | Check-in history exposed information across events | Medium · assigned staff could see unrelated guest details | CONFIRMED | `src/app/admin/(panel)/checkin/[eventId]/page.tsx:33–35` | Run the cross-event history assertion in the check-in browser test and verify the generic other-event label without a guest name or ticket code. | Guest privacy loss in the recent scan list. | Restrict the ticket join to the same event and mask wrong-event codes, including older entries. | `0ab1c69` |

## Phase 3 control checklist

The evidence below incorporates the [Phase 3 record](docs/SECURITY_PHASE_3.md). Timing samples and earlier history scans are from that review. A pass applies only to the stated scope. Provider checks remain separate.

**PASS** means the named application control was confirmed by source inspection or a local test.
**FAIL** means a required guarantee is missing. **N/A** identifies inactive or external functionality.
**NEEDS-CHECK** marks a deployment or provider decision still open. All short file paths below are relative to `src` unless otherwise stated.

### Authentication and sessions

| Control | Result | Evidence |
|---|---|---|
| Session cookie, storage and expiry | PASS | `server/auth.ts:10–65` sets a host-only `__Host-` cookie in production with Secure, HttpOnly, SameSite=Lax and path /. PostgreSQL stores SHA-256 of the random token. The request-scoped lookup checks revocation, active status and expiry and caps 12-hour renewals at seven days from creation. |
| Logout, password change, password reset | PASS | `server/auth.ts:40` revokes the presented session. `app/admin/actions/auth.ts:95–130` revokes all sessions on reset and other sessions on change. `server/passwords.ts` stores a hash for 60 minutes. The reset transaction consumes an unused and unexpired row conditionally. |
| Reset acknowledgement and timing | PASS | `62f4b20` moved lookup, mail and audit to Next's [after callback](https://nextjs.org/docs/app/api-reference/functions/after). Both valid addresses follow the same response path, including IP throttling. The browser test observed identical messages and delivery only to the active test admin. The Phase 3 sample measured 116 ms for the unknown address and 57 ms for the active one. Phase 4 observed 141 ms and 53 ms respectively. These samples do not establish timing equivalence. Latency varies by environment and request. |
| Member routes | PASS | `app/(auth)/login`, `app/(auth)/auth/callback` and `app/(account)/account/[[...section]]` redirect to events. The guest navigation test passes. The production server-action manifest has 35 exports and excludes authenticate, saveProfile and memberSignOut. |
| Member OAuth and customer linking | N/A | Disabled. `lib/member-auth.ts` limits return paths to local account and event routes. Dormant `server/member-auth.ts:60` can link an unclaimed customer by verified email. Before reactivation, review ownership of historical guest bookings and explicitly approve any linking policy. |

### Authorization

| Control | Result | Evidence |
|---|---|---|
| Admin actions accepting identifiers | PASS | `app/admin/actions/events.ts` validates event, category and assignment UUIDs. Categories are scoped to their event. `bookings.ts` validates payment, booking and note IDs and checks payment verification, booking management or the note permission. Refunds also require payment visibility. `ops.ts` checks scan, waitlist and gallery permissions. `settings.ts` checks admin IDs, site slots and existing template keys. Management permissions are global for their area. |
| Assigned event boundary | PASS | `app/admin/(panel)/checkin/[eventId]/page.tsx`, `app/admin/actions/ops.ts:17` and `server/checkin.ts:30` enforce permission and event assignment before ticket access. `d256268` limits responses for other events. `0ab1c69` scopes the recent list's ticket join and masks wrong-event codes, including historical entries. |
| Admin roles and grants | PASS | `lib/permissions.ts` limits grants and reserves admin management to Super Admins. `app/admin/actions/settings.ts:159–221` enforces role and status values, disallows self-removal and locks active supervisors in order before checking the actor and last-supervisor rule. `5883396` includes a manual concurrency check in `docs/ADMIN_SETUP.md`. The simultaneous role-change scenario received a source review only. |
| Notes | PASS | `app/admin/actions/bookings.ts:60` limits the entity type to four choices. Booking, customer and waitlist notes use the corresponding management permission. Payment notes use the site's payment write permission, `payments.verify`. In `d40847e`, read-only viewers retain existing notes without the editor. |
| Exports | PASS | `app/api/admin/export/[kind]/route.ts` requires both dataset access and `data.export`. Queries bind values and select fixed sort fragments. Successful exports record filters, row count and actor. Browser steps 22 and 25 check refusal and audit. |
| Booking, tickets, receipts, payment | PASS | `server/bookings.ts:254–304` compares the stored digest using `safeEqual` and omits the digest from the return value. Payment checks ownership again under a row lock. Receipt lookup checks a UUID and constant-time signature match first. Invalid links show a generic not-found screen. The local production missing-booking response streamed HTTP 200 with the not-found fallback and no payment UI. The access test checks the rendered content as well as the status. |

### Data handling

| Control | Result | Evidence |
|---|---|---|
| Database queries | PASS | No `sql.unsafe` calls under `src/`. `server/queries.ts:70,152`, `queries2.ts:25` and `app/admin/actions/ops.ts:133` select fixed SQL fragments. Analytics uses tagged queries. The migration runner separately executes checked-in SQL files. |
| HTML, QR and URLs | PASS | The two raw HTML sites are the encoded event JSON-LD and server QR SVG generated from `signTicket(t.code)`. `server/validators.ts:16–29` checks site paths or HTTPS for media and HTTPS for links. Event fields use those validators. Gallery reels use an Instagram HTTPS pattern in `app/admin/actions/ops.ts:84`. |
| Email | PASS | `server/notify.ts:107–166` escapes body, heading and ticket content for HTML. `2e8a680` removes line breaks from saved subjects and again after substitution at delivery. A local mailbox test checks the resulting single-line header. |
| CSV | PASS | All four export branches use `server/queries.ts:97` to quote cells and prefix leading spreadsheet formula characters. |

### Booking and abuse controls

| Control | Result | Evidence |
|---|---|---|
| Pricing and inventory | PASS | `server/bookings.ts:117–211` checks publication, booking window, quantity, event ownership and active category. Category price comes from PostgreSQL. The reservation update tests remaining capacity. `db/migrations/0001_platform.sql:132,194` enforces inventory and amount arithmetic. |
| Concurrent operations | PASS | Booking and payment locks, conditional stock updates and unique indexes in `0001_platform.sql:240–248,278` restrict live UTR reuse, duplicate verification and repeated admission. Browser steps 12–20 cover duplicate UTRs, a concurrent final-seat race, repeated verification and late review. A late confirmation must reacquire seats. Rejected, failed and expired references are excluded from the live UTR index. |
| OTP | PASS | `server/checkout-verification.ts:17–62` binds email, event, random challenge, expiry and six-digit code with HMAC. Six attempts per challenge in ten minutes, twelve sends per IP in ten minutes and one per email per minute. `bookings.idempotency_key` is unique and uses the verified challenge ID. |
| Entry | PASS | `d256268` requires signatures for camera scans. Authorized staff retain manual ID entry. The server limits each staff account to 120 checks per minute, logs outcomes and records the admission method. A client-supplied manual flag never grants staff access. The scanner test uses synthetic video. |
| Cron | PASS | `app/api/cron/expire/route.ts:16–32` checks configuration and compares the bearer value with `safeEqual`. An unauthenticated local production request returned 401. Daily schedule is in `vercel.json`. |
| Public request limits | PASS | `server/bookings.ts:120` allows eight booking attempts per ten minutes per IP before OTP verification. Payment allows ten per ten minutes before parsing. `server/waitlist.ts:24` allows six per ten minutes. Email and challenge keys are behind IP limits. Cron deletes rate windows older than one day. Many distinct IPs can still grow the table between cleanups. |
| Contact endpoint | N/A locally / NEEDS-CHECK | `features/contact/service.ts` posts to an optional external endpoint. There is no local contact handler. Verify throttling at the receiving service before enabling it. |
| Body size | PASS | The installed Next guide documents the default 1 MB Server Action limit. `6a3a23a` adds byte counting before multipart parsing, including when a size header is absent or incorrect. Payment allows 5 MB plus 64 KB form overhead and checks the file separately. The small admin upload route caps files at 4 MB. Host limits can be lower. |

### Uploads and storage

| Control | Result | Evidence |
|---|---|---|
| Signing and confirmation | PASS for completed uploads | `app/api/admin/uploads/folders.ts` maps folders to permissions. Signing and confirmation both authorize. The server generates the path. `c91e444` checks total stored size from the range response or file metadata and reads a bounded prefix. Confirmation checks image signatures and extensions or gallery video signatures. Failed size or format checks request deletion. SVG and HTML are outside the accepted formats. Gallery and site images retain the 25 MB limit, other images 20 MB and gallery videos 200 MB. |
| Storage enforcement before confirmation | N/A locally / NEEDS-CHECK | Signed uploads go directly to the media bucket. The application cannot guarantee that every client completes confirmation. Verify bucket MIME and size restrictions and clean up abandoned objects. A signature check on a prefix does not validate every byte in a media file. |
| Overwrite and bucket selection | PASS in code / NEEDS-CHECK on Supabase | `server/storage.ts` issues signed uploads for the public bucket only, requests overwrite disabled on signing and PUT, and uses exclusive creation locally. The local repeat write returned 409. `scripts/storage-metadata.test.mjs` checks request headers and size handling with simulated responses. Live policies remain unverified. |
| Payment evidence | PASS in code / NEEDS-CHECK on Supabase | `app/api/booking/[code]/payment/route.ts` verifies booking access before storing a screenshot privately. `app/api/admin/payments/[id]/screenshot/route.ts` requires `payments.view` and a UUID. Responses use private no-store, nosniff and a default-deny content policy. The application does not generate a public screenshot link. |
| Development storage | PASS | With production mode and no storage credentials the local media GET and upload PUT both returned 404. `server/storage.ts:37` disables the local driver in production. |

### Dependencies and configuration

| Control | Result | Evidence |
|---|---|---|
| Git history | PASS for the scanned refs | Gitleaks 8.30.1 ran locally with full redaction and all available refs in the non-shallow checkout. Including merge diffs, the baseline scan reported 46 commits and zero matches. A clean scan does not cover secrets shared in messages, ignored files or unreachable commits. |
| Browser secrets | PASS for the checked build | The local environment name check found only expected public names. Static browser build output was checked for service-role, signing, Gmail password, database URL and cron variable names. No matching markers. The isolated builds had no live secrets. Repeat on the deployed artifact. |
| Dependencies | PASS locally | `c26353e` pins Next 16.5.1 and retains Nodemailer 10.6.6. Both match the lockfile. The Phase 3 `npm audit --omit=dev` reported zero known vulnerabilities. Dependabot checks npm and GitHub Actions weekly. The read-only workflow runs audit and unit tests on pull requests, pushes to main, on schedule and manually. Hosted CI status was not checked in Phase 4. |
| Production credentials | PASS for local checks | `8b3b5de` checks each operation's required configuration. The database URL needs a PostgreSQL scheme, host, user and password of at least 12 characters. Signing requires 32 characters and cron 16. Obvious placeholders and fewer than eight distinct characters are rejected in production. The development signing fallback cannot run there. These are format checks only. |
| Error handling | PASS for inspected paths | `server/errors.ts` maps known errors to client-safe results and uses generic text for unexpected failures. The shared `components/ui/ErrorScreen.tsx` displays a reference digest without the SQL query, database record IDs or a stack trace. Restrict provider log access. |

## Owner checks before release

All hosted settings below are **NEEDS-CHECK**. No provider settings, passwords or database records were changed by this review.

- [ ] Rotate the database password previously shared in chat if it is still active. Update the local and Vercel database URLs together, redeploy and confirm connectivity. Preserve the separate ticket-signing secret for existing booking links and QRs.
- [ ] In [Supabase](https://supabase.com/docs/guides/platform/going-into-prod), verify RLS on every public table. `0001_platform.sql:399–408` enables it on application tables and `scripts/db-migrate.mjs` enables it for `schema_migrations`. Check the actual project for drift.
- [ ] Confirm the screenshot bucket is private and only intended website media is public. Review policies for both buckets on `storage.objects`, including grants to public, anonymous and authenticated roles. Confirm neither bucket grants anonymous or authenticated users direct storage policies. Check that private files cannot be read without authorization. Check [bucket limits](https://supabase.com/docs/guides/storage/buckets/fundamentals), signed-upload size reporting and overwrite behavior using disposable media in a preview project.
- [ ] Disable the Supabase Data API if unused or restrict exposed schemas and roles. Verify SSL enforcement, strong credentials, account 2FA and backups or point-in-time recovery. Test restoration in isolation.
- [ ] In [Vercel deployment protection](https://vercel.com/docs/deployment-protection), protect previews with authentication. Use separate preview credentials and production-only scope for production secrets. Require team 2FA and verify system environment variables are enabled for trusted client IP selection.
- [ ] Review Vercel firewall rate rules and challenge options for login and OTP, plus throttling on the optional external contact endpoint. Check cron execution and rate-table cleanup.
- [ ] Test the real storage, Instagram, phone camera, ticket delivery and a successful booking on a protected preview. Check CSP reports before moving beyond report-only. Check forwarding headers and signed storage responses with the actual provider.
- [ ] Use a dedicated Gmail sender with 2-Step Verification and an app password. If a custom sending domain is introduced, configure SPF and DKIM.
- [ ] When a custom domain is added, enable registrar lock and 2FA, review the DNS CAA record, and verify HTTPS for every subdomain before considering HSTS preload submission.

## Residual risks and release decisions

- **Privileged sign-in remains password-only.** F3 is open to preserve the current workflow. Require unique passwords and platform two-factor authentication while planning enrollment and recovery for supervisors, payment verifiers, staff administrators and settings managers. Platform two-factor authentication does not cover the app's own login.
- **Payment review remains manual.** A numeric reference or screenshot alone cannot prove settlement. Staff must match the amount, payee and reference in the receiving UPI account before confirming. Handle late payments and refunds through the existing review process.
- **Booking links have no separate expiry.** Anyone holding a valid private link may see the booking. Keep query strings out of shared logs, screenshots and analytics, and control mailbox access. Existing signatures remain valid for compatibility. Replacing the signing root requires a migration plan.
- **The browser policy is report-only.** It records potential violations in the browser without blocking them. Check real media, contact submissions, Instagram embeds, uploads and the scanner on a protected preview before enabling enforcement. The HSTS header alone does not confirm a domain is preloaded.
- **Hosted guarantees remain unverified.** A direct upload can stop before confirmation. Bucket restrictions, cleanup, firewall limits, correct request attribution and per-environment secrets still matter. No live provider, physical camera, public deployment or actual payment was tested.
- **Additional checks remain.** The last-supervisor concurrency rule was reviewed in source. Run the two-session exercise before relying on that scenario. Revisit linking and consent before restoring member accounts.

## Phase 4 final verification

| Check | Result | Evidence and limits |
|---|---|---|
| `node --test scripts/*.test.mjs` | PASS | 9 passed, 0 failed, 0 skipped. Covered body size, proxy selection, production configuration, signature compatibility and storage metadata. |
| `npm run typecheck` | PASS | TypeScript completed without errors. |
| `npm run build` | PASS | Next.js 16.5.1 production build completed in the isolated copy. The production manifest listed 35 actions and excluded the three dormant member actions. |
| `npm audit --omit=dev` | PASS | The registry returned 0 known vulnerabilities for the production dependency tree at review time. This excludes development dependencies. |
| `npm run test:e2e` | PASS | 38 of 38 passed on a local development server with disposable PostgreSQL, a simulated camera and a test mailbox. This included small-screen navigation, guest checkout, payment review, booking access, staff checks, gallery uploads and CSP observations. |
| Browser build scan | PASS | No matches in `.next/static` for the service-role, database URL, Gmail password, signing secret and cron secret variable markers. No production secrets were loaded. |
| Production response headers | PASS locally | Four HTTP 200 responses from the local production server. The private booking was opened with a valid synthetic link and checked for the booking code and absence of the not-found fallback. |

### Reproducing the local checks

Use a disposable clone with Node 24, the committed lockfile and test-only configuration. Run the commands above. Follow [Admin setup](docs/ADMIN_SETUP.md) for the browser suite, which creates records and changes local settings. The storage unit tests simulate provider responses. To repeat the Phase 3 history check, use `gitleaks git --log-opts="--all -m" --redact=100 --no-banner .` in a full local clone and review results privately.

## Production build header evidence

Selected lines from `curl -sSI` on the local production build. Nonces are redacted and the private booking path is represented by its route pattern. The test build omitted external service origins. Deployed headers and browser behavior over HTTPS require a separate check.

### /

~~~http
HTTP/1.1 200 OK
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
X-Frame-Options: DENY
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Permissions-Policy: camera=(self), microphone=(), geolocation=()
content-security-policy-report-only: default-src 'self'; script-src 'self' 'nonce-[redacted]' 'strict-dynamic' https://www.instagram.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ; media-src 'self' blob: ; connect-src 'self'  ; frame-src https://www.instagram.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate
~~~

### /events/diwali-szn

~~~http
HTTP/1.1 200 OK
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
X-Frame-Options: DENY
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Permissions-Policy: camera=(self), microphone=(), geolocation=()
content-security-policy-report-only: default-src 'self'; script-src 'self' 'nonce-[redacted]' 'strict-dynamic' https://www.instagram.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ; media-src 'self' blob: ; connect-src 'self'  ; frame-src https://www.instagram.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate
~~~

### /booking/[code]

~~~http
HTTP/1.1 200 OK
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
X-Frame-Options: DENY
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Permissions-Policy: camera=(self), microphone=(), geolocation=()
Cache-Control: no-store
content-security-policy-report-only: default-src 'self'; script-src 'self' 'nonce-[redacted]' 'strict-dynamic' https://www.instagram.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ; media-src 'self' blob: ; connect-src 'self'  ; frame-src https://www.instagram.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
~~~

### /admin/login

~~~http
HTTP/1.1 200 OK
X-Content-Type-Options: nosniff
referrer-policy: same-origin
X-Frame-Options: DENY
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Permissions-Policy: camera=(self), microphone=(), geolocation=()
cache-control: no-store
content-security-policy-report-only: default-src 'self'; script-src 'self' 'nonce-[redacted]' 'strict-dynamic' https://www.instagram.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ; media-src 'self' blob: ; connect-src 'self'  ; frame-src https://www.instagram.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
x-robots-tag: noindex, nofollow
~~~

## Appendix · Source index for data flows

The following source locations supplement the data flow table. They include shared components, constant expressions, dormant code and fixed queries alongside input-dependent uses. Line numbers refer to the reviewed snapshot.

### Dynamic attributes and raw HTML

- `src/app/(site)/about/page.tsx` lines 194
- `src/app/(site)/booking/[code]/page.tsx` lines 95, 129
- `src/app/(site)/booking/[code]/tickets/page.tsx` lines 32, 59, 107
- `src/app/(site)/contact/page.tsx` lines 38, 48, 54, 68
- `src/app/(site)/events/[slug]/checkout/page.tsx` lines 22
- `src/app/(site)/events/[slug]/page.tsx` lines 91, 215, 280, 286
- `src/app/(site)/memories/[slug]/page.tsx` lines 122, 184, 246
- `src/app/(site)/memories/page.tsx` lines 64, 89, 92
- `src/app/(site)/page.tsx` lines 246, 264
- `src/app/admin/(panel)/activity/page.tsx` lines 123
- `src/app/admin/(panel)/bookings/[id]/page.tsx` lines 92, 140, 176, 219, 222, 223
- `src/app/admin/(panel)/bookings/page.tsx` lines 30, 65
- `src/app/admin/(panel)/checkin/page.tsx` lines 35, 42
- `src/app/admin/(panel)/customers/[id]/page.tsx` lines 56, 76, 94, 95
- `src/app/admin/(panel)/customers/page.tsx` lines 26, 68
- `src/app/admin/(panel)/denied/page.tsx` lines 17
- `src/app/admin/(panel)/events/[id]/page.tsx` lines 46, 99, 247, 248, 250, 251, 267, 273
- `src/app/admin/(panel)/events/page.tsx` lines 67, 109, 135
- `src/app/admin/(panel)/gallery/[eventId]/page.tsx` lines 42, 94, 96, 98
- `src/app/admin/(panel)/gallery/page.tsx` lines 41, 79, 85
- `src/app/admin/(panel)/notifications/page.tsx` lines 86
- `src/app/admin/(panel)/page.tsx` lines 109, 135
- `src/app/admin/(panel)/payments/[id]/page.tsx` lines 86, 99, 128, 183
- `src/app/admin/(panel)/payments/page.tsx` lines 38, 79, 97
- `src/app/admin/(panel)/settings/page.tsx` lines 42
- `src/app/admin/(panel)/waitlist/page.tsx` lines 26
- `src/components/admin/AdminShell.tsx` lines 100
- `src/components/admin/BookingFilters.tsx` lines 84
- `src/components/admin/ImageUpload.tsx` lines 60
- `src/components/admin/RangeFilter.tsx` lines 18
- `src/components/admin/SiteImageEditor.tsx` lines 42
- `src/components/admin/ui.tsx` lines 108, 149, 158
- `src/components/events/EventCard.tsx` lines 13, 38, 44, 47, 52
- `src/components/events/EventCarousel.tsx` lines 155, 206
- `src/components/events/EventIndex.tsx` lines 55, 75
- `src/components/gallery/EmptyState.tsx` lines 26
- `src/components/gallery/GalleryGrid.tsx` lines 36, 77, 79
- `src/components/gallery/InstagramReel.tsx` lines 115, 116, 141
- `src/components/gallery/Lightbox.tsx` lines 135, 140, 141
- `src/components/gallery/VideoPlayer.tsx` lines 85, 86
- `src/components/home/DiwaliFeature.tsx` lines 102, 106, 109, 119
- `src/components/home/Hero.tsx` lines 34, 87, 114
- `src/components/layout/Footer.tsx` lines 19, 31, 44, 55, 60
- `src/components/layout/Header.tsx` lines 97, 109, 121, 122, 179, 201
- `src/components/layout/LoginShell.tsx` lines 15
- `src/components/ui/ErrorScreen.tsx` lines 39
- `src/components/ui/Logo.tsx` lines 13
- `src/components/ui/Media.tsx` lines 169
- `src/components/ui/RoundButton.tsx` lines 16
- `src/components/ui/SectionNav.tsx` lines 28
- `src/features/booking/BookingPanel.tsx` lines 53, 56, 76, 122, 130
- `src/features/booking/PaymentReceipt.tsx` lines 14, 16
- `src/features/booking/PaymentView.tsx` lines 102, 126
- `src/features/contact/ContactForm.tsx` lines 80
- `src/features/member/AccountTabs.tsx` lines 18
- `src/features/member/MemberTicket.tsx` lines 70, 86

### Tagged queries and fragments

- `src/app/(site)/booking/[code]/tickets/page.tsx` lines 41
- `src/app/admin/(panel)/activity/page.tsx` lines 52, 58, 61, 62
- `src/app/admin/(panel)/bookings/[id]/page.tsx` lines 23, 57, 60, 63, 65, 68
- `src/app/admin/(panel)/checkin/[eventId]/page.tsx` lines 28, 32
- `src/app/admin/(panel)/checkin/page.tsx` lines 12
- `src/app/admin/(panel)/customers/[id]/page.tsx` lines 19, 22, 27, 32
- `src/app/admin/(panel)/events/[id]/page.tsx` lines 24, 29, 32, 239, 291
- `src/app/admin/(panel)/events/page.tsx` lines 20
- `src/app/admin/(panel)/gallery/[eventId]/page.tsx` lines 19, 22, 25
- `src/app/admin/(panel)/gallery/page.tsx` lines 16
- `src/app/admin/(panel)/layout.tsx` lines 33, 36
- `src/app/admin/(panel)/notifications/page.tsx` lines 41, 65, 102
- `src/app/admin/(panel)/payments/[id]/page.tsx` lines 20, 60, 64
- `src/app/admin/(panel)/payments/page.tsx` lines 21
- `src/app/admin/(panel)/settings/page.tsx` lines 155
- `src/app/admin/actions/auth.ts` lines 33, 42, 43, 71, 75, 104, 111, 112, 126, 128, 129
- `src/app/admin/actions/bookings.ts` lines 75, 97
- `src/app/admin/actions/events.ts` lines 108, 110, 129, 131, 153, 159, 163, 194, 196, 201, 202, 203, 204, 235, 239, 245, 259, 281, 282
- `src/app/admin/actions/ops.ts` lines 32, 34, 49, 94, 95, 115, 120, 123, 128, 130, 132, 133, 136, 137, 157
- `src/app/admin/actions/settings.ts` lines 110, 171, 195, 200, 209, 210, 231, 254, 257, 267
- `src/app/api/admin/payments/[id]/screenshot/route.ts` lines 15
- `src/app/api/booking/[code]/payment/route.ts` lines 50
- `src/app/api/cron/expire/route.ts` lines 24, 30
- `src/app/receipt/[id]/page.tsx` lines 18
- `src/features/member/profile-actions.ts` lines 14
- `src/server/analytics.ts` lines 98, 131, 146, 157, 184, 193, 203
- `src/server/audit.ts` lines 17, 33
- `src/server/auth.ts` lines 27, 43, 51
- `src/server/bookings.ts` lines 66, 69, 97, 137, 170, 175, 180, 191, 204, 211, 213, 258, 300, 328, 339, 366, 369, 373, 376, 379, 422, 465, 470, 474, 497, 501, 514, 516, 521, 577, 579, 583, 588, 591, 596, 598, 644, 652, 657, 659, 661, 662, 672, 706, 710, 711, 720
- `src/server/catalog.ts` lines 73, 80, 86
- `src/server/checkin.ts` lines 41, 51, 116, 120, 144
- `src/server/checkout-verification.ts` lines 30, 36
- `src/server/member-auth.ts` lines 47, 65, 73, 79, 92, 97
- `src/server/member-records.ts` lines 9, 34
- `src/server/notify.ts` lines 78, 85, 92, 102, 114, 178, 186, 194, 197, 200, 203
- `src/server/passwords.ts` lines 17
- `src/server/queries.ts` lines 48, 50, 51, 53, 54, 55, 56, 58, 60, 61, 62, 63, 70, 71, 78, 86, 87, 92, 131, 132, 133, 134, 135, 136, 137, 138, 139, 145, 153, 154, 160, 161
- `src/server/queries2.ts` lines 24, 26, 27, 38, 39, 61, 62, 63, 64, 65, 66, 75, 79, 80
- `src/server/request.ts` lines 14
- `src/server/settings.ts` lines 72, 82
- `src/server/siteImages.ts` lines 14
- `src/server/waitlist.ts` lines 28, 36, 41, 44, 51

### CSV and mail output

- `src/app/api/admin/export/[kind]/route.ts` lines 39, 51, 61, 68
- `src/server/notify.ts` lines 157

### HTTP requests

- `src/components/admin/directUpload.ts` lines 47, 68, 79
- `src/features/booking/PaymentView.tsx` lines 184
- `src/features/contact/service.ts` lines 25
- `src/server/storage.ts` lines 70, 94, 115, 160, 185

### DOM URL assignments

- `src/components/gallery/InstagramReel.tsx` lines 25
- `src/features/member/MemberTicket.tsx` lines 45, 50

### Filesystem and path operations

- `src/lib/media.ts` lines 16, 24
- `src/server/storage.ts` lines 21, 84, 85, 86, 103, 141, 168
