#!/usr/bin/env node
// End-to-end acceptance run for the booking, UPI verification and admin flows.
//
//   1. Start a LOCAL Postgres, run `npm run db:migrate`, create an admin:
//        ADMIN_PASSWORD=... npm run admin:create -- --email owner@test.local --name Owner
//   2. In both shells set E2E_MAIL_DIR to the same empty temporary directory.
//      Start the local test server with DATABASE_URL set, a 32+ character TICKET_SIGNING_SECRET,
//      GMAIL_USER=club.test@gmail.com GMAIL_APP_PASSWORD=e2e-test-only-01 NODE_OPTIONS="--import=./scripts/e2e-mail.mjs" npm run dev
//   3. E2E_ADMIN_EMAIL=owner@test.local E2E_ADMIN_PASSWORD=... npm run test:e2e
//
// The script writes clearly labelled TEST data (a test event, test merchant details, test
// customers) and therefore refuses to run against anything but a localhost database.
// It never touches a real payment provider.

import { createRequire } from "node:module";
import crypto from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

loadEnv();
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.E2E_BASE_URL || "http://localhost:3000";
const DB_URL = process.env.DATABASE_URL;
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const SHOTS = process.env.E2E_SCREENSHOTS || "";

if (!DB_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD || !process.env.E2E_MAIL_DIR) {
  console.error("Set DATABASE_URL, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD and E2E_MAIL_DIR.");
  process.exit(2);
}
const host = new URL(DB_URL).hostname;
if (!["localhost", "127.0.0.1", "::1", ""].includes(host) && process.env.E2E_ALLOW_REMOTE_DB !== "yes") {
  console.error(`Refusing to write test data to ${host}. Use a local database.`);
  process.exit(2);
}

const sql = postgres(DB_URL, { max: 3, onnotice: () => {} });
const run = crypto.randomBytes(3).toString("hex");
const SLUG = `e2e-test-night-${run}`;
const TITLE = `E2E Test Night ${run}`;
const results = [];
let failed = 0;

async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    results.push({ name, ok: false, error: e.message });
    console.log(`  ✗ ${name}\n      ${e.message.split("\n").slice(0, 4).join("\n      ")}`);
    if (process.env.E2E_BAIL) throw e;
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function eq(a, b, msg) {
  if (a !== b) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}
const utr = () => String(400000000000 + Math.floor(Math.random() * 99999999999));

async function login(page, email, password) {
  await page.goto(`${BASE}/admin/login`);
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
}
async function confirmDialog(page, trigger, submit, receivedAmount) {
  await page.getByRole("button", { name: trigger, exact: true }).first().click();
  const dlg = page.locator("dialog[open]");
  await dlg.waitFor();
  if (receivedAmount) await dlg.locator('input[name="receivedAmount"]').fill(receivedAmount);
  await dlg.getByRole("button", { name: submit, exact: true }).click();
  await dlg.waitFor({ state: "detached" }).catch(() => {});
  await page.waitForTimeout(400);
}
function mailbox(email) {
  const dir = process.env.E2E_MAIL_DIR;
  return readdirSync(dir).filter(file => file.endsWith(".json"))
    .map(file => JSON.parse(readFileSync(path.join(dir, file), "utf8")))
    .filter(message => message.to.includes(email));
}

async function verifyEmail(page, email) {
  await page.fill('input[name="instagram"]', "@club_test");
  await page.getByRole("button", { name: "Send email code" }).click();
  await page.locator('input[name="otp"]').waitFor();
  const message = mailbox(email).find(m => m.subject === "Your CLUB SZN checkout code");
  assert(message, "verification email is addressed to this buyer");
  eq(message.from, "club.test@gmail.com", "OTP sender");
  const code = message.text.match(/Enter (\d{6})/)[1];
  await page.fill('input[name="otp"]', code);
  return code;
}

async function book(page, { qty = 1, name = "Test Customer", email, phone = "9876543210" }) {
  await page.goto(`${BASE}/events/${SLUG}`);
  assert(await page.locator('input[name="email"]').count() === 0, "event page does not ask for guest details");
  await page.getByRole("link", { name: "Buy tickets" }).click();
  for (let i = 1; i < qty; i++) await page.getByRole("button", { name: "One more" }).click();
  await page.fill('form input[name="name"]', name);
  await page.fill('form input[name="phone"]', phone);
  await page.fill('form input[name="email"]', email);
  await page.check('input[name="consent"]');
  const code = await verifyEmail(page, email);
  if (qty === 2) {
    await page.fill('input[name="otp"]', code === "000000" ? "000001" : "000000");
    await page.getByRole("button", { name: /Continue to payment/ }).click();
    await page.getByRole("alert").filter({ hasText: /six-digit code/ }).waitFor();
    eq((await category()).reserved, 0, "wrong code cannot hold inventory");
    await page.fill('input[name="otp"]', code);
  }
  await page.getByRole("button", { name: /Continue to payment/ }).click();
}
async function bookingFromUrl(page) {
  await page.waitForURL(/\/booking\/[A-Z0-9-]+\?k=/, { timeout: 20000 });
  const u = new URL(page.url());
  const code = u.pathname.split("/")[2];
  const [b] = await sql`select * from bookings where code = ${code}`;
  return { code, url: page.url(), b };
}
async function submitUtr(page, value) {
  await page.fill('input[name="utr"]', value);
  await page.fill('input[name="payerName"]', "  Test Payer  ");
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/payment") && r.request().method() === "POST"),
    page.getByRole("button", { name: /Submit payment for verification|Submit for review/ }).click(),
  ]);
  const body = await res.json().catch(() => ({}));
  await page.waitForTimeout(800); // let the page refresh
  return { status: res.status(), body };
}
async function notFoundPage(url) {
  // Public pages stream behind a loading UI, so a missing page may arrive with status 200 and the not-found body.
  const r = await fetch(url, { redirect: "manual" });
  const html = await r.text();
  return { status: r.status, html, notFound: r.status === 404 || /NEXT_HTTP_ERROR_FALLBACK;404|not found|could not be found/i.test(html) };
}
async function decodeQr(image) {
  const src = await image.getAttribute("src");
  const png = require("pngjs").PNG.sync.read(Buffer.from(src.split(",")[1], "base64"));
  return require("jsqr")(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
}
async function category() {
  const [c] = await sql`select c.* from ticket_categories c join events e on e.id = c.event_id where e.slug = ${SLUG}`;
  return c;
}

const browser = await chromium.launch();
const admin = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const customer = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const violations = new Set();
for (const context of [admin, customer]) {
  await context.exposeBinding("recordPolicyViolation", (_, directive) => violations.add(directive));
  await context.addInitScript(() => {
    if (window === window.top) {
      document.addEventListener("securitypolicyviolation", (event) => {
        window.recordPolicyViolation(event.effectiveDirective);
      });
    }
  });
}
const ap = await admin.newPage();
const cp = await customer.newPage();
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

let eventId, b1, b2, b3, sharedUtr, ticketCodes;

console.log(`\nCLUB SZN end-to-end run ${run} against ${BASE}\n`);

try {
  // Clean slate for rate limits (local DB only) and payment settings off.
  await sql`delete from rate_limits`;
  await sql`update settings set value = value || '{"acceptingPayments": false}'::jsonb where key = 'payment'`;

  await step("Page policies use fresh nonces and permit the scanner", async () => {
    const seen = new Set();
    for (const route of ["/", "/admin/login", "/"]) {
      const response = await cp.goto(BASE + route);
      const headers = response.headers();
      const policy = headers["content-security-policy"] || headers["content-security-policy-report-only"];
      const nonce = policy?.match(/'nonce-([^']+)'/)?.[1];
      assert(nonce && !seen.has(nonce), "expected a fresh nonce");
      seen.add(nonce);
      assert(await cp.evaluate((value) => Array.from(document.scripts).some(s => s.nonce === value), nonce),
        "framework scripts need the document nonce");
      eq(headers["x-frame-options"], "DENY", "framing");
      assert(headers["strict-transport-security"]?.includes("max-age=63072000"), "missing HSTS");
      assert(headers["permissions-policy"]?.includes("camera=(self)"), "camera must remain enabled");
    }
  });

  await step("Guest routes send visitors to events and only staff have a sign-in page", async () => {
    for (const route of ["/login", "/auth/callback", "/account", "/account/tickets"]) {
      await cp.goto(BASE + route);
      await cp.waitForURL(BASE + "/events");
      eq(await cp.locator('a[href^="/login"]').count(), 0, "member login links");
    }
  });

  await step("Public navigation fits small phones, landscape and laptop screens", async () => {
    const page = await customer.newPage();
    try {
      await page.goto(BASE);
      await page.evaluate(() => document.fonts.ready);
      await page.locator('[aria-controls="mobile-menu"]').click();
      const menu = page.getByRole("dialog", { name: "Menu" });
      await menu.waitFor();
      for (const [width, height] of [[320, 568], [844, 390], [390, 844]]) {
        await page.setViewportSize({ width, height });
        assert(await menu.evaluate(el => el.scrollHeight <= el.clientHeight + 1), `menu clipped at ${width}px`);
        assert(await page.locator("#hero-title").evaluate(el => el.getBoundingClientRect().right <= innerWidth),
          `headline overflows at ${width}px`);
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await menu.waitFor({ state: "hidden" });
      await page.waitForFunction(() => document.documentElement.style.overflow !== "hidden");
      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Events/i }).click();
      await page.waitForURL(BASE + "/events");
    } finally {
      await page.close();
    }
  });

  await step("Password recovery returns the same acknowledgement for either address", async () => {
    const [template] = await sql`select subject from notification_templates where key = 'password_reset'`;
    await sql`update notification_templates set subject = ${"Password\r\nreset"} where key = 'password_reset'`;
    try {
      const acknowledgements = [];
      const timings = [];
      for (const email of [`absent-${run}@test.local`, ADMIN_EMAIL]) {
        await cp.goto(BASE + "/admin/forgot-password");
        await cp.fill('input[name="email"]', email);
        const started = Date.now();
        await cp.getByRole("button", { name: "Send reset link" }).click();
        const status = cp.getByText(/If that email belongs to an active admin/);
        await status.waitFor();
        timings.push(Date.now() - started);
        acknowledgements.push(await status.innerText());
      }
      eq(acknowledgements[0], acknowledgements[1], "same reset response");
      console.log("  Reset acknowledgement times in ms (unknown, active)", timings);
      for (let i = 0; i < 80 && !mailbox(ADMIN_EMAIL).length; i++)
        await cp.waitForTimeout(100);
    } finally {
      await sql`update notification_templates set subject = ${template.subject} where key = 'password_reset'`;
    }
    assert(mailbox(ADMIN_EMAIL).some(message => message.subject === "Password reset"),
      "reset email reached the test mailbox with a single-line subject");
    eq(mailbox(`absent-${run}@test.local`).length, 0, "no email for unknown address");
  });

  await step("01 Admin routes are protected; wrong password is refused", async () => {
    const r = await fetch(`${BASE}/admin/bookings`, { redirect: "manual" });
    assert([302, 303, 307, 308].includes(r.status), `expected redirect, got ${r.status}`);
    const api = await fetch(`${BASE}/api/admin/export/bookings`);
    assert([401, 403, 307].includes(api.status), `export API without session returned ${api.status}`);
    await login(ap, ADMIN_EMAIL, "definitely-wrong-password");
    await ap.getByText(/incorrect|invalid|wrong/i).first().waitFor({ timeout: 8000 });
    assert(ap.url().includes("/admin/login"), "should stay on login");
  });

  await step("Admin throttling is scoped to the email and address", async () => {
    const hash = crypto.createHash("sha256").update(ADMIN_EMAIL.trim().toLowerCase()).digest("hex");
    const [pair] = await sql`select key from rate_limits where key like ${"login-pair:%:" + hash}`;
    assert(pair, "missing scoped limit");
    await sql`update rate_limits set count = 8 where key = ${pair.key}`;
    await login(ap, ADMIN_EMAIL, ADMIN_PASSWORD);
    await ap.getByText(/too many sign-in attempts/i).first().waitFor({ timeout: 8000 });
    const [user] = await sql`select locked_until, failed_attempts from admin_users where lower(email) = ${ADMIN_EMAIL.toLowerCase()}`;
    assert(!user.locked_until && !user.failed_attempts, "account should remain unlocked");
    const [global] = await sql`select count from rate_limits where key = ${"login-email:" + hash}`;
    eq(global.count, 1, "blocked pair must not deplete global allowance");
    await sql`update rate_limits set window_start = now() - interval '16 minutes' where key = ${pair.key}`;
  });

  await step("02 Admin signs in and sees the overview", async () => {
    await login(ap, ADMIN_EMAIL, ADMIN_PASSWORD);
    await ap.waitForURL(`${BASE}/admin`, { timeout: 20000 });
    await ap.getByRole("heading", { level: 1 }).waitFor();
    await shot(ap, "admin-overview");
  });

  if (!process.env.SUPABASE_URL) {
    await step("Site photos upload, crop, publish independently and revert to defaults", async () => {
      await ap.getByRole("link", { name: "Site images", exact: true }).click();
      await ap.waitForURL(`${BASE}/admin/site-images`);
      const editor = (id) => ap.locator(`form:has(input[name="slot"][value="${id}"])`);
      await ap.setViewportSize({ width: 390, height: 844 });
      await shot(ap, "site-images-mobile");
      assert(await ap.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "mobile image editor fits screen");
      await ap.setViewportSize({ width: 1360, height: 900 });
      const png = await ap.locator("h1").screenshot({ type: "png" });
      const missing = await customer.request.post(`${BASE}/api/admin/uploads/sign`, {
        data: { folder: "site", contentType: "image/png", size: png.length },
      });
      assert([401, 403].includes(missing.status()), "anonymous uploads denied");
      const signed = await admin.request.post(BASE + "/api/admin/uploads/sign", {
        data: { folder: "site", contentType: "image/png", size: png.length },
      });
      const local = await signed.json();
      assert(local.upload?.url.startsWith("/api/admin/uploads/local?"), "expected local upload");
      const upload = () => admin.request.put(BASE + local.upload.url, { headers: local.upload.headers, data: png });
      eq((await upload()).status(), 200, "first upload succeeds");
      eq((await upload()).status(), 409, "stored object is write-once");
      const confirmed = await admin.request.post(BASE + "/api/admin/uploads/confirm", { data: { path: local.path } });
      eq(confirmed.status(), 200, "stored PNG confirmed");
      for (const id of ["community", "aboutWide"]) {
        const form = editor(id);
        await form.locator('input[type="file"]').setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png });
        await form.locator('[name="alt"]').fill(`Test ${id}`);
        await form.locator('[name="x"]').press("Home");
        await form.getByRole("button", { name: "Save photo" }).click();
        await form.getByText("Site photo saved.").waitFor({ timeout: 10000 });
      }
      await ap.reload();
      await shot(ap, "site-images");
      eq(await editor("community").locator('[name="x"]').inputValue(), "0", "crop persisted");
      const desktop = await admin.newPage();
      for (const [page, route, id] of [[desktop, "/", "community"], [cp, "/about", "aboutWide"]]) {
        await page.goto(BASE + route);
        const img = page.locator(`img[alt="Test ${id}"]`);
        await img.scrollIntoViewIfNeeded();
        await img.evaluate(el => el.decode());
        const fit = await img.evaluate(el => {
          const style = getComputedStyle(el);
          return [style.objectFit, style.objectPosition, el.clientWidth === el.parentElement.clientWidth && el.clientHeight === el.parentElement.clientHeight];
        });
        eq(fit[0], "cover", "photo fills frame without stretching");
        eq(fit[1], "0% 50%", "photo crop");
        assert(fit[2], "photo matches frame dimensions");
      }
      await desktop.close();
      for (const id of ["community", "aboutWide"]) {
        const form = editor(id);
        await form.getByRole("button", { name: "Remove" }).click();
        await form.getByRole("button", { name: "Confirm removal" }).click();
        await form.getByText("Site photo saved.").waitFor({ timeout: 10000 });
      }
      await cp.reload();
      eq(await cp.locator('img[alt="Test aboutWide"]').count(), 0, "removed image no longer appears");
    });
  }

  await step("03 Create a draft event with a ticket category; drafts stay hidden", async () => {
    await ap.goto(`${BASE}/admin/events/new`);
    await ap.fill('input[name="title"]', TITLE);
    await ap.fill('input[name="slug"]', SLUG);
    await ap.fill('textarea[name="summary"]', "Automated test event. Not a real CLUB SZN night.");
    await ap.fill('input[name="starts_at"]', "2030-01-10T21:00");
    await ap.fill('input[name="venue"]', "Test venue");
    await ap.selectOption('select[name="booking_mode"]', "tickets");
    await ap.getByRole("button", { name: "Create draft" }).click();
    await ap.waitForURL(/\/admin\/events\/[0-9a-f-]+\?tab=tickets/, { timeout: 20000 });
    eventId = ap.url().match(/events\/([0-9a-f-]{36})/)[1];
    await ap.fill('input[name="name"]', "Test Pass");
    await ap.fill('input[name="price"]', "499");
    await ap.fill('input[name="capacity"]', "3");
    await ap.getByRole("button", { name: "Add category" }).click();
    await ap.getByText("Test Pass").first().waitFor();
    const c = await category();
    eq(c?.price_paise, 49900, "price stored in paise");
    const pub = await notFoundPage(`${BASE}/events/${SLUG}`);
    assert(pub.notFound, `draft event page must be not-found (status ${pub.status})`);
    assert(!pub.html.includes("Automated test event"), "draft content must not render");
    const list = await (await fetch(`${BASE}/events`)).text();
    assert(!list.includes(TITLE), "draft must not be listed on /events");
  });

  await step("04 Publish; the event appears on the public site", async () => {
    await ap.goto(`${BASE}/admin/events/${eventId}`);
    await confirmDialog(ap, "Publish", "Publish");
    const [e] = await sql`select status from events where id = ${eventId}`;
    eq(e.status, "published", "event status");
    const list = await (await fetch(`${BASE}/events`)).text();
    assert(list.includes(TITLE), "published event listed on /events");
  });

  await step("Event structured data preserves HTML-like text and stays in one JSON block", async () => {
    const title = "Music </script> & <encore>";
    try {
      await sql`update events set title = ${title} where id = ${eventId}`;
      await cp.goto(`${BASE}/events/${SLUG}`);
      const data = cp.locator('script[type="application/ld+json"]');
      eq(await data.count(), 1, "one event JSON block");
      const text = await data.textContent();
      assert(!/[<>&]/.test(text), "markup delimiters encoded");
      eq(JSON.parse(text).name, title, "original title preserved");
    } finally {
      await sql`update events set title = ${TITLE} where id = ${eventId}`;
    }
  });

  await step("Homepage Memories only promotes a selected past event, independently of featured events", async () => {
    const slug = `past-${run}`;
    const [past] = await sql`
      insert into events (slug, title, status, starts_at, ends_at)
      values (${slug}, 'Archive Night', 'published', now() - interval '2 days', now() - interval '1 day')
      returning id`;
    const [previous] = await sql`select value from settings where key = 'homepage_memories'`;
    const badge = cp.locator('section[aria-labelledby="hero-title"] a[href^="/memories/"]');
    const picker = ap.locator('#homepage-memories select');
    const save = ap.getByRole("button", { name: "Save badge" });
    try {
      await sql`update events set featured = true where id = ${eventId}`;
      await ap.goto(`${BASE}/admin/gallery`);
      eq(await picker.locator(`option[value="${eventId}"]`).count(), 0, "upcoming event excluded");
      await picker.selectOption(past.id);
      await save.click();
      await ap.getByText("Now showing · Archive Night — Memories").waitFor();
      await cp.goto(BASE);
      await badge.getByText("Archive Night — Memories", { exact: true }).waitFor();
      eq(await badge.getAttribute("href"), `/memories/${slug}`, "badge target");
      assert(await cp.locator(`#featured a[href="/events/${SLUG}"]`).count(), "upcoming event still featured");
      await cp.goto(`${BASE}/memories/${slug}`);
      await cp.locator("#gallery-title").waitFor();

      // A stale admin form must not be able to promote a rescheduled event.
      await sql`update events set ends_at = now() + interval '1 day', phase_override = 'past' where id = ${past.id}`;
      await save.click();
      await ap.getByText("Choose a published event that has already ended.").waitFor();
      await cp.goto(BASE);
      eq(await badge.count(), 0, "in-progress event hidden even with manual past override");
      await sql`update events set ends_at = now() - interval '1 day', status = 'draft' where id = ${past.id}`;
      await cp.reload();
      eq(await badge.count(), 0, "draft hidden");
      await sql`update events set status = 'published' where id = ${past.id}`;
      await ap.reload();
      eq(await picker.inputValue(), past.id, "selection persisted");
      await picker.selectOption("");
      await save.click();
      await ap.locator("#homepage-memories").getByText("Hidden", { exact: true }).waitFor();
      await cp.reload();
      eq(await badge.count(), 0, "hidden badge never falls back to featured events");
    } finally {
      await sql`update events set featured = false where id = ${eventId}`;
      await sql`update events set status = 'archived' where id = ${past.id}`;
      if (previous) await sql`update settings set value = ${sql.json(previous.value)} where key = 'homepage_memories'`;
      else await sql`delete from settings where key = 'homepage_memories'`;
    }
  });

  await step("05 Without merchant details, checkout stays closed", async () => {
    await cp.goto(`${BASE}/events/${SLUG}`);
    eq(await cp.getByRole("button", { name: /Continue to payment/ }).count(), 0, "checkout button count");
  });

  await sql`update settings set value = value || ${sql.json({
    merchantName: "TEST MERCHANT (e2e)",
    upiId: "test-merchant@e2e",
    qrImagePath: null,
    acceptingPayments: true,
    holdMinutes: 5,
  })} where key = 'payment'`;

  await step("06 Customer books 2 tickets; amount is computed on the server and seats are held", async () => {
    await book(cp, { qty: 2, email: `e2e-a-${run}@test.local` });
    b1 = await bookingFromUrl(cp);
    eq(b1.b.extra.Instagram, "@club_test", "Instagram username saved on booking");
    eq(b1.b.receipt_email, `e2e-a-${run}@test.local`, "verified recipient saved");
    eq(b1.b.amount_paise, 99800, "amount");
    eq(b1.b.status, "awaiting_payment", "booking status");
    const c = await category();
    eq(c.reserved, 2, "reserved seats");
    await cp.getByText("test-merchant@e2e").first().waitFor();
    const link = new URL(await cp.locator('a[href^="upi://pay"]').getAttribute("href"));
    eq(link.searchParams.get("am"), "998.00", "fixed total in rupees");
    eq(link.searchParams.get("cu"), "INR", "currency");
    const [attempt] = await sql`select id from payments where booking_id = ${b1.b.id}`;
    eq(link.searchParams.get("tr"), attempt.id.replaceAll("-", ""), "payment-specific reference");
    eq(await decodeQr(cp.getByAltText(/Pay .* for booking/)), link.href, "QR matches mobile request");
    await cp.getByText(/₹998/).first().waitFor();
    const body = await cp.locator("body").innerText();
    assert(/not confirmed|verify|verification/i.test(body), "payment disclaimer shown");
    assert(!/payment successful/i.test(body), "must not claim success");
    await shot(cp, "customer-payment");
    try {
      for (const [width, height] of [[320, 568], [1024, 768], [1366, 768]]) {
        await cp.setViewportSize({ width, height });
        const fits = await cp.locator("main input, main button, main img").evaluateAll(controls =>
          controls.every(el => {
            const rect = el.getBoundingClientRect();
            return rect.left >= 0 && rect.right <= innerWidth && (el.tagName !== "BUTTON" || el.scrollWidth <= el.clientWidth + 1);
          }));
        assert(fits, `payment controls clipped at ${width}px`);
      }
    } finally {
      await cp.setViewportSize({ width: 390, height: 844 });
    }
  });

  await step("07 Refreshing the payment page does not restart the timer", async () => {
    const before = b1.b.hold_expires_at.getTime();
    const original = await category();
    await sql`update ticket_categories set price_paise = price_paise + 100 where id = ${original.id}`;
    try {
      await cp.reload();
      const href = await cp.locator('a[href^="upi://pay"]').getAttribute("href");
      eq(new URL(href).searchParams.get("am"), "998.00", "existing hold keeps original price");
    } finally {
      await sql`update ticket_categories set price_paise = ${original.price_paise} where id = ${original.id}`;
    }
    const [b] = await sql`select hold_expires_at from bookings where id = ${b1.b.id}`;
    eq(b.hold_expires_at.getTime(), before, "hold_expires_at");
    assert(before - Date.now() <= 5 * 60_000 + 2000, "hold is at most 5 minutes");
  });

  await step("08 A booking link with a wrong token is refused", async () => {
    const r = await notFoundPage(`${BASE}/booking/${b1.code}?k=forged-token-value-1234567890`);
    assert(r.notFound, `expected not-found, got ${r.status}`);
    assert(!r.html.includes("test-merchant@e2e") && !r.html.includes("Test Customer"), "no booking details leaked");
  });

  await step("09 Checkout can't ask for more seats than remain", async () => {
    const p = await customer.newPage();
    await p.goto(`${BASE}/events/${SLUG}/checkout`);
    await p.getByText("1 left").first().waitFor();
    assert(await p.getByRole("button", { name: "One more" }).isDisabled(), "stepper capped at remaining seats");
    eq((await category()).reserved, 2, "reserved unchanged");
    await p.close();
  });

  await step("Payment requires a numeric UTR and a nonblank payer name", async () => {
    await cp.goto(b1.url);
    const reference = cp.locator('input[name="utr"]');
    const payer = cp.locator('input[name="payerName"]');
    assert(await reference.evaluate(input => input.validity.valueMissing), "empty UTR blocked");
    await reference.click();
    await reference.pressSequentially("ds0123-45!6", { delay: 30 });
    eq(await reference.inputValue(), "0123456", "typing keeps only digits and preserves leading zeroes");
    await reference.fill("ab 0123456789@#");
    eq(await reference.inputValue(), "0123456789", "mixed input filtered");
    assert(await payer.evaluate(input => input.validity.valueMissing), "empty payer name blocked");
    await payer.fill("   ");
    assert(await payer.evaluate(input => !input.checkValidity()), "blank payer name blocked");

    const k = new URL(b1.url).searchParams.get("k");
    for (const fields of [
      { utr: "", payerName: "Test Payer" },
      { utr: "ds1234567890", payerName: "Test Payer" },
      { utr: "123-456", payerName: "Test Payer" },
      { utr: "123456789012" },
      { utr: "123456789012", payerName: "   " },
    ]) {
      const response = await cp.request.post(`${BASE}/api/booking/${b1.code}/payment`, { multipart: { k, ...fields } });
      eq(response.status(), 400, "invalid payment rejected by API");
    }
  });

  await step("10 Customer submits a UTR; booking moves to verification", async () => {
    sharedUtr = utr();
    await cp.goto(b1.url);
    const r = await submitUtr(cp, sharedUtr);
    eq(r.status, 200, `submit status (${JSON.stringify(r.body)})`);
    const [p] = await sql`select status, utr, payer_name from payments where booking_id = ${b1.b.id} order by created_at desc limit 1`;
    eq(p.status, "verification_pending", "payment status");
    eq(p.utr, sharedUtr, "utr stored");
    eq(p.payer_name, "Test Payer", "trimmed payer name stored");
    const [b] = await sql`select status from bookings where id = ${b1.b.id}`;
    eq(b.status, "payment_submitted", "booking status");
    await shot(cp, "customer-submitted");
  });

  await step("11 An expired hold releases its seat and shows the expiry message", async () => {
    const p = await customer.newPage();
    await book(p, { qty: 1, email: `e2e-b-${run}@test.local`, phone: "9123456780" });
    b2 = await bookingFromUrl(p);
    eq((await category()).reserved, 3, "reserved after second booking");
    await sql`update bookings set hold_expires_at = now() - interval '1 second' where id = ${b2.b.id}`;
    await p.reload();
    await p.getByText(/expired/i).first().waitFor();
    const [b] = await sql`select status, inventory_state from bookings where id = ${b2.b.id}`;
    eq(b.status, "expired", "booking status");
    eq(b.inventory_state, "released", "inventory state");
    eq((await category()).reserved, 2, "seat released");
    await shot(p, "customer-expired");
    b2.page = p;
  });

  await step("12 The same UTR cannot be used on a second booking", async () => {
    const r = await submitUtr(b2.page, sharedUtr);
    assert(r.status >= 400, `duplicate UTR must be refused (got ${r.status})`);
    await b2.page.getByRole("alert").filter({ hasText: /already/i }).first().waitFor();
    const n = await sql`select 1 from payments where booking_id = ${b2.b.id} and utr is not null`;
    eq(n.length, 0, "no UTR stored");
  });

  await step("13 A payment after expiry is accepted for review and flagged as late", async () => {
    const r = await submitUtr(b2.page, utr());
    eq(r.status, 200, `late submit status (${JSON.stringify(r.body)})`);
    const [b] = await sql`select status, late_payment from bookings where id = ${b2.b.id}`;
    eq(b.late_payment, true, "late flag");
    eq(b.status, "expired", "booking stays expired");
  });

  await step("14 Two customers race for the last seat: exactly one gets it", async () => {
    const [c1, c2] = [await browser.newContext(), await browser.newContext()];
    const [p1, p2] = [await c1.newPage(), await c2.newPage()];
    const fill = async (p, i) => {
      await p.goto(`${BASE}/events/${SLUG}/checkout`);
      await p.fill('form input[name="name"]', `Racer ${i}`);
      await p.fill('form input[name="phone"]', `98765000${i}${i}`);
      await p.fill('form input[name="email"]', `e2e-race${i}-${run}@test.local`);
      await verifyEmail(p, `e2e-race${i}-${run}@test.local`);
      await p.check('input[name="consent"]');
    };
    await Promise.all([fill(p1, 1), fill(p2, 2)]);
    await Promise.all([
      p1.getByRole("button", { name: /Continue to payment/ }).click(),
      p2.getByRole("button", { name: /Continue to payment/ }).click(),
    ]);
    await Promise.all([p1.waitForTimeout(6000), p2.waitForTimeout(6000)]);
    const won = [p1, p2].filter((p) => p.url().includes("/booking/"));
    eq(won.length, 1, "winners");
    const c = await category();
    eq(c.reserved + c.sold, 3, "reserved + sold");
    b3 = await bookingFromUrl(won[0]);
    b3.page = won[0];
    // Close only the losing customer's browser: the winner's page is reused in step 18.
    await (won[0] === p1 ? c2 : c1).close().catch(() => {});
  });

  await step("15 Admin verifies the payment; tickets are issued and revenue counts it", async () => {
    const [p] = await sql`select id from payments where booking_id = ${b1.b.id} and status = 'verification_pending'`;
    await ap.goto(`${BASE}/admin/payments/${p.id}`);
    const second = await admin.newPage();
    await second.goto(`${BASE}/admin/payments/${p.id}`); // opened before the first verify lands
    await ap.getByRole("button", { name: "Verify payment", exact: true }).click();
    const dialog = ap.locator("dialog[open]");
    await dialog.locator('[name="receivedAmount"]').fill("997.99");
    await dialog.getByRole("button", { name: "Yes, verify and issue tickets" }).click();
    await dialog.getByText(/must match the full booking total/).waitFor();
    eq((await sql`select 1 from tickets where booking_id = ${b1.b.id}`).length, 0, "mismatch issues no tickets");
    await ap.reload();
    await shot(ap, "admin-payment-review");
    await confirmDialog(ap, "Verify payment", "Yes, verify and issue tickets", "998.00");
    const [b] = await sql`select status from bookings where id = ${b1.b.id}`;
    eq(b.status, "confirmed", "booking status");
    const t = await sql`select code from tickets where booking_id = ${b1.b.id} order by seq`;
    eq(t.length, 2, "tickets issued");
    ticketCodes = t.map((r) => r.code);
    const c = await category();
    eq(c.sold, 2, "sold");
    b1.second = second;
  });

  await step("16 Verifying the same payment again does not create duplicate tickets", async () => {
    await confirmDialog(b1.second, "Verify payment", "Yes, verify and issue tickets", "998");
    const t = await sql`select 1 from tickets where booking_id = ${b1.b.id}`;
    eq(t.length, 2, "ticket count after double verify");
    const v = await sql`select 1 from payments where booking_id = ${b1.b.id} and status = 'verified'`;
    eq(v.length, 1, "verified payments");
    await b1.second.close();
  });

  await step("17 Customer sees QR tickets; an unpaid booking has none", async () => {
    await cp.goto(b1.url);
    await cp.getByText("Payment receipt QR", { exact: true }).click();
    const receipt = await cp.getByRole("link", { name: "Open payment receipt" }).getAttribute("href");
    eq(await decodeQr(cp.getByAltText("Scan to view the payment receipt")), BASE + receipt, "receipt QR destination");
    await cp.goto(BASE + receipt);
    await cp.getByText("₹998", { exact: true }).waitFor();
    assert((await notFoundPage(BASE + receipt.split("?")[0] + "?s=invalid")).notFound, "invalid receipt denied");
    await cp.goto(b1.url.replace("?k=", "/tickets?k="));
    for (const code of ticketCodes) await cp.getByText(code).first().waitFor();
    const confirmations = mailbox(`e2e-a-${run}@test.local`).filter(m => m.attachments?.length);
    eq(confirmations.length, 1, "one ticket email after duplicate payment approval");
    const [message] = confirmations;
    eq(message.from, "club.test@gmail.com", "ticket sender");
    eq(message.attachments.length, 2, "one email QR per issued ticket");
    for (const code of ticketCodes) {
      assert(message.text.includes(code) && message.html.includes("cid:" + code), "ticket ID in email");
      const attachment = message.attachments.find(a => a.cid === code);
      const png = require("pngjs").PNG.sync.read(Buffer.from(attachment.content, "base64"));
      const payload = require("jsqr")(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
      const image = cp.getByRole("img", { name: "QR code for ticket " + code });
      // Rasterize the actual ticket SVG so a sticky header or page transition cannot cover the QR.
      const data = await image.locator("svg").evaluate(async (svg) => {
        const size = svg.viewBox.baseVal.width * 8;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const qr = new Image();
        qr.src = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
        await qr.decode();
        canvas.getContext("2d").drawImage(qr, 0, 0, size, size);
        return canvas.toDataURL().split(",")[1];
      });
      const siteQr = require("pngjs").PNG.sync.read(Buffer.from(data, "base64"));
      const sitePayload = require("jsqr")(new Uint8ClampedArray(siteQr.data), siteQr.width, siteQr.height)?.data;
      assert(payload?.startsWith("SZN1." + code + "."), "email carries signed ticket code");
      eq(payload, sitePayload, "email and site have identical scannable QR payloads");
    }
    assert((await cp.locator("svg").count()) >= 2, "QR SVGs rendered");
    await shot(cp, "customer-tickets");
    const r = await fetch(b3.url.replace("?k=", "/tickets?k="), { redirect: "manual" });
    const html = r.status === 200 ? await r.text() : "";
    assert(!/TKT-[A-Z0-9]{4}-[A-Z0-9]{4}/.test(html), "unpaid booking must not show tickets");
  });

  await step("18 Rejecting a payment issues no tickets and releases the seat", async () => {
    await b3.page.goto(b3.url);
    eq((await submitUtr(b3.page, utr())).status, 200, "submit status");
    const [p] = await sql`select id from payments where booking_id = ${b3.b.id} and status = 'verification_pending'`;
    await ap.goto(`${BASE}/admin/payments/${p.id}`);
    await ap.getByRole("button", { name: "Reject", exact: true }).click();
    const dlg = ap.locator("dialog[open]");
    await dlg.locator('textarea[name="reason"]').fill("E2E: UTR not found in the test account.");
    await dlg.locator('select[name="resolution"]').selectOption("close");
    await dlg.getByRole("button", { name: "Reject payment" }).click();
    await ap.waitForTimeout(1200);
    const [b] = await sql`select status, inventory_state from bookings where id = ${b3.b.id}`;
    eq(b.status, "rejected", "booking status");
    eq(b.inventory_state, "released", "inventory");
    eq((await sql`select 1 from tickets where booking_id = ${b3.b.id}`).length, 0, "tickets");
    eq((await category()).reserved, 0, "reserved");
  });

  await step("19 The late payment can be verified because a seat is free again", async () => {
    const [p] = await sql`select id from payments where booking_id = ${b2.b.id} and status = 'payment_submitted'`;
    await ap.goto(`${BASE}/admin/payments/${p.id}`);
    await ap.getByText(/late/i).first().waitFor();
    await confirmDialog(ap, "Verify payment", "Yes, verify and issue tickets", "499");
    const [b] = await sql`select status from bookings where id = ${b2.b.id}`;
    eq(b.status, "confirmed", "late booking confirmed");
    const c = await category();
    eq(c.sold, 3, "sold");
    assert(c.sold + c.reserved <= c.capacity, "never oversold");
  });

  await step("20 Check-in: valid admits once, repeats and fakes are refused", async () => {
    await ap.goto(`${BASE}/admin/checkin/${eventId}`);
    // Headless Chromium may have no camera device. Check browser policy
    // independently, then exercise the scanner with actual synthetic frames.
    await ap.bringToFront();
    assert(await ap.evaluate(() => document.featurePolicy.allowsFeature("camera")), "camera blocked by policy");
    await ap.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        const stream = canvas.captureStream(10);
        const timer = setInterval(() => {
          if (!stream.active) clearInterval(timer);
          else canvas.getContext("2d").fillRect(0, 0, 320, 240);
        }, 100);
        return stream;
      };
    });
    await ap.getByRole("button", { name: "Start camera" }).click();
    await ap.getByRole("button", { name: "Stop camera" }).click();
    const input = ap.getByPlaceholder("TKT-XXXX-XXXX");
    const check = async (code) => {
      await input.fill(code);
      await ap.getByRole("button", { name: "Check", exact: true }).click();
      await ap.waitForTimeout(900);
    };
    await check(ticketCodes[0]);
    await ap.getByText("Admit", { exact: true }).first().waitFor();
    await shot(ap, "admin-checkin");
    await check(ticketCodes[0]);
    await ap.getByText("Already used", { exact: true }).first().waitFor();
    await check("TKT-ZZZZ-ZZZZ");
    await ap.getByText("Invalid ticket", { exact: true }).first().waitFor();
    eq((await sql`select 1 from checkins where result = 'admitted'`).filter(Boolean).length >= 1, true, "admitted row");
    const [{ n }] = await sql`select count(*)::int n from checkins c join tickets t on t.id = c.ticket_id where t.code = ${ticketCodes[0]} and c.result = 'admitted'`;
    eq(n, 1, "admitted once");
    const [limit] = await sql`select count from rate_limits where key like 'scan:%'`;
    assert(limit?.count >= 3, "manual checks count toward the staff limit");
  });

  await step("21 Dashboard revenue equals verified payments only", async () => {
    const [{ v }] = await sql`select coalesce(sum(amount_paise),0)::bigint v from payments where status = 'verified'`;
    await ap.goto(`${BASE}/admin?range=30d`);
    const text = await ap.locator("main").innerText();
    const expected = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(v) / 100);
    assert(text.includes(expected), `overview should show ₹${expected}`);
  });

  await step("22 Check-in staff cannot open payments, exports or settings", async () => {
    const email = `e2e-staff-${run}@test.local`;
    const { spawnSync } = await import("node:child_process");
    const r = spawnSync("node", ["scripts/create-admin.mjs", "--email", email, "--name", "E2E Staff", "--role", "checkin_staff"], {
      env: { ...process.env, ADMIN_PASSWORD: "staff-pass-e2e-123" },
      encoding: "utf8",
    });
    assert(r.status === 0, r.stderr || r.stdout);
    const ctx = await browser.newContext();
    const sp = await ctx.newPage();
    await login(sp, email, "staff-pass-e2e-123");
    await sp.waitForURL((u) => u.pathname.startsWith("/admin") && !u.pathname.includes("/login"), { timeout: 20000 });
    for (const path of ["/admin/payments", "/admin/settings", "/admin/site-images", "/admin/gallery", "/admin/bookings"]) {
      await sp.goto(`${BASE}${path}`);
      assert(sp.url().includes("/admin/denied"), `${path} should be denied, got ${sp.url()}`);
    }
    const siteUpload = await sp.request.post(`${BASE}/api/admin/uploads/sign`, {
      data: { folder: "site", contentType: "image/png", size: 1024 },
    });
    eq(siteUpload.status(), 403, "staff cannot upload site images");
    const res = await sp.request.get(`${BASE}/api/admin/export/bookings`);
    eq(res.status(), 403, "export API status");
    // Not assigned to the event: scanning is refused there.
    await sp.goto(`${BASE}/admin/checkin/${eventId}`);
    assert(sp.url().includes("/admin/denied") || (await sp.getByText(/not assigned|denied/i).count()) > 0, "unassigned event refused");
    // An existing wrong-event record must not expose the other event's guest.
    const [assigned] = await sql`select id from events where slug = 'diwali-szn'`;
    const [staff] = await sql`select id from admin_users where email = ${email}`;
    const [other] = await sql`select id, holder_name from tickets where code = ${ticketCodes[0]}`;
    await sql`insert into admin_event_assignments(admin_id, event_id) values (${staff.id}, ${assigned.id})`;
    await sql`insert into checkins(ticket_id, event_id, scanned_code, result, admin_id)
      values (${other.id}, ${assigned.id}, ${ticketCodes[0]}, 'wrong_event', ${staff.id})`;
    await sp.goto(`${BASE}/admin/checkin/${assigned.id}`);
    await sp.getByText("Ticket for another event", { exact: true }).first().waitFor();
    const feed = await sp.locator("main").innerText();
    assert(!feed.includes(other.holder_name) && !feed.includes(ticketCodes[0]), "cross-event ticket details hidden");
    await ctx.close();
    await sql`update admin_users set status = 'disabled' where email = ${email}`;
  });

  await step("23 Gallery: a draft is hidden, publishing shows it on Memories", async () => {
    const [ev] = await sql`select id from events where slug = 'diwali-szn'`;
    assert(ev, "Diwali SZN must exist (migration 0002)");
    const reel = `https://www.instagram.com/reel/E2E${run.toUpperCase()}/`;
    await ap.goto(`${BASE}/admin/gallery/${ev.id}`);
    await ap.fill('input[name="url"]', reel);
    const galleryAction = async (name) => {
      const saved = ap.waitForResponse(r => r.request().method() === "POST" && r.url() === ap.url());
      await ap.getByRole("button", { name, exact: true }).first().click();
      await (await saved).finished();
    };
    await galleryAction("Add");
    const [m] = await sql`select id, status from event_media where url = ${reel}`;
    eq(m?.status, "draft", "media status");
    assert(!(await (await fetch(`${BASE}/memories/diwali-szn`)).text()).includes(reel), "draft hidden");
    await ap.reload();
    await galleryAction("Publish");
    eq((await sql`select status from event_media where id = ${m.id}`)[0].status, "published", "published");
    assert((await (await fetch(`${BASE}/memories/diwali-szn`)).text()).includes(reel), "published reel visible");
    // Exercise the actual lazy loader without contacting Instagram.
    await cp.route("https://www.instagram.com/embed.js", route => route.fulfill({
      contentType: "application/javascript",
      body: `window.instgrm = { Embeds: { process() {
        const frame = document.createElement("iframe");
        frame.src = "https://www.instagram.com/reel/example/embed/";
        document.querySelector(".instagram-media").replaceWith(frame);
      } } };`,
    }));
    await cp.route("https://www.instagram.com/reel/example/embed/", route => route.fulfill({
      contentType: "text/html", body: "<p>Embedded reel</p>",
    }));
    await cp.goto(BASE + "/memories/diwali-szn");
    await cp.locator("#reels").scrollIntoViewIfNeeded();
    await cp.frameLocator('iframe[src*="instagram.com"]').first().getByText("Embedded reel").waitFor({ timeout: 9000 });
    await sql`update event_media set status = 'archived' where id = ${m.id}`; // remove the test item again
  });

  await step("24 Waitlist joins are recorded without promising a ticket", async () => {
    const p = await customer.newPage();
    await p.goto(`${BASE}/events/${SLUG}/checkout`);
    await p.getByText("Sold out").first().waitFor(); // every seat is sold now: the waitlist form shows directly
    await p.fill('form input[name="name"]', "Waitlist Tester");
    await p.fill('form input[name="phone"]', "9000000001");
    await p.fill('form input[name="email"]', `e2e-wait-${run}@test.local`);
    await Promise.all([
      p.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/events/${SLUG}`)),
      p.locator("form").getByRole("button", { name: /waitlist/i }).click(),
    ]);
    await p.waitForTimeout(800);
    const body = await p.locator("body").innerText();
    assert(!/guaranteed|confirmed ticket/i.test(body), "no ticket promise");
    eq((await sql`select 1 from waitlist_entries where email = ${`e2e-wait-${run}@test.local`}`).length, 1, "entry");
    await p.close();
  });

  await step("25 CSV export contains the bookings and is audited", async () => {
    const res = await ap.request.get(`${BASE}/api/admin/export/bookings?q=${b1.code}`);
    eq(res.status(), 200, "status");
    const text = await res.text();
    assert(text.includes(b1.code), "booking code in CSV");
    const [a] = await sql`select 1 from audit_logs where action = 'data.exported' order by created_at desc limit 1`;
    assert(a, "export audit entry");
  });

  await step("26 Audit log records verification and cannot be edited", async () => {
    const rows = await sql`select action from audit_logs where entity_id = ${b1.b.id} or action like 'payment.%'`;
    assert(rows.some((r) => r.action === "payment.verified"), "payment.verified logged");
    assert(rows.some((r) => r.action === "payment.rejected"), "payment.rejected logged");
    let blocked = false;
    try {
      await sql`update audit_logs set summary = 'tampered' where id = (select max(id) from audit_logs)`;
    } catch {
      blocked = true;
    }
    assert(blocked, "audit UPDATE must fail");
    await ap.goto(`${BASE}/admin/activity`);
    await ap.getByText("payment.verified").first().waitFor();
  });

  await step("27 Cancelling a checked-in booking is refused", async () => {
    await ap.goto(`${BASE}/admin/bookings/${b1.b.id}`);
    const btn = ap.getByRole("button", { name: /Cancel booking/ });
    if ((await btn.count()) > 0) {
      await btn.first().click();
      const dlg = ap.locator("dialog[open]");
      const reason = dlg.locator('textarea[name="reason"], input[name="reason"]');
      if (await reason.count()) await reason.first().fill("E2E check");
      await dlg.getByRole("button", { name: /Cancel booking|Confirm/ }).last().click();
      await ap.waitForTimeout(1200);
    }
    const [b] = await sql`select status from bookings where id = ${b1.b.id}`;
    eq(b.status, "confirmed", "booking still confirmed");
  });

  await step("28 A verified payment keeps one receipt through refunds", async () => {
    await cp.goto(b2.url);
    await cp.getByText("Payment receipt QR", { exact: true }).click();
    const receipt = await cp.getByRole("link", { name: "Open payment receipt" }).getAttribute("href");
    const [payment] = await sql`select id from payments where booking_id=${b2.b.id} and status='verified'`;
    for (const [status, label] of [["refund_pending", "Refund pending"], ["refunded", "Refunded"]]) {
      await sql`update payments set status=${status} where id=${payment.id}`;
      await cp.goto(BASE + receipt);
      await cp.getByText(label, { exact: true }).waitFor();
      await cp.getByText(payment.id, { exact: true }).waitFor();
    }
  });

  await step("Admin and guest workflows have no CSP violations", async () => {
    assert(!violations.size, "CSP directives reported: " + [...violations].join(", "));
  });
} finally {
  // Leave the test event archived so it never shows on the public site.
  if (eventId) await sql`update events set status = 'archived' where id = ${eventId}`.catch(() => {});
  await sql`update settings set value = value || '{"acceptingPayments": false}'::jsonb where key = 'payment'`.catch(() => {});
  await browser.close();
  await sql.end();
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed${failed ? `, ${failed} failed` : ""}.\n`);
process.exit(failed ? 1 : 0);
