import { NextResponse } from "next/server";
import { submitPayment } from "@/server/bookings";
import { toResult } from "@/server/errors";
import { SCREENSHOT_MAX_BYTES, newObjectPath, putObject, removeObjects, sniffImage } from "@/server/storage";
import { boundedBody, BodyTooLarge } from "@/server/bounded-body";
import { requestMeta, rateLimit } from "@/server/request";
import { safeEqual, sha256 } from "@/server/crypto";
import { db, isDbConfigured } from "@/server/db";

/**
 * Customer submits the numeric UTR, payer name and, optionally, a
 * screenshot. The screenshot is stored in the PRIVATE bucket and is only
 * supporting information for the admin: it never confirms anything.
 */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!isDbConfigured()) return NextResponse.json({ ok: false, error: "Bookings are not available." }, { status: 503 });
  const { code } = await params;
  try {
    const { ip } = await requestMeta();
    if (!(await rateLimit(`utr:${ip}`, 10, 600)).allowed) {
      return NextResponse.json({ ok: false, error: "Too many attempts. Please wait a few minutes and try again.", code: "rate-limited" }, { status: 429 });
    }
  } catch (e) {
    return NextResponse.json(toResult(e), { status: 503 });
  }
  let form: FormData;
  try {
    form = await boundedBody(req, SCREENSHOT_MAX_BYTES + 64 * 1024).formData();
  } catch (e) {
    if (e instanceof BodyTooLarge) {
      return NextResponse.json({ ok: false, error: "The screenshot must be smaller than 5 MB." }, { status: 413 });
    }
    return NextResponse.json({ ok: false, error: "Invalid submission." }, { status: 400 });
  }
  const token = String(form.get("k") ?? "");
  const utr = String(form.get("utr") ?? "");
  const payerName = form.get("payerName");
  if (typeof payerName !== "string") {
    return NextResponse.json({ ok: false, error: "Enter the name on the paying UPI account." }, { status: 400 });
  }
  const file = form.get("screenshot");

  let screenshotPath: string | null = null;
  try {
    if (file instanceof File && file.size > 0) {
      if (file.size > SCREENSHOT_MAX_BYTES) {
        return NextResponse.json({ ok: false, error: "The screenshot must be smaller than 5 MB." }, { status: 413 });
      }
      // Check ownership before writing a file. submitPayment checks again under lock.
      const [booking] = await db()<{ access_hash: string }[]>`select access_hash from bookings where code = ${code}`;
      if (!booking || !safeEqual(booking.access_hash, sha256(token))) {
        return NextResponse.json({ ok: false, error: "Booking not found.", code: "not-found" }, { status: 404 });
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const kind = sniffImage(buf);
      if (!kind || kind.type === "image/avif") {
        return NextResponse.json({ ok: false, error: "The screenshot must be a JPG, PNG or WebP image." }, { status: 415 });
      }
      screenshotPath = newObjectPath("payment-proofs", kind.ext);
      await putObject("private", screenshotPath, buf, kind.type);
    }
    const r = await submitPayment({ code, token, utr, payerName, screenshotPath });
    return NextResponse.json({ ok: true, late: r.late });
  } catch (e) {
    if (screenshotPath) await removeObjects("private", [screenshotPath]).catch(() => {});
    const r = toResult(e);
    const status = !r.ok && r.code === "not-found" ? 404 : !r.ok && r.code === "rate-limited" ? 429 : 400;
    return NextResponse.json(r, { status: r.ok ? 200 : status });
  }
}
