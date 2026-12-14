import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { GALLERY_PHOTO_MAX_MB } from "@/lib/gallery";
import { signingKey } from "./crypto";
import { NotConfiguredError } from "./db";

/**
 * File storage with two drivers:
 *
 *  - Supabase Storage (production): SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 *    Public bucket  (SUPABASE_PUBLIC_BUCKET, default "media")   → event posters, gallery, merchant QR
 *    Private bucket (SUPABASE_PRIVATE_BUCKET, default "private") → customer payment screenshots
 *    The service-role key stays on the server; browsers upload with short-lived signed URLs.
 *
 *  - Local disk (development only): files under .data/storage, served by /api/media.
 */
export type Bucket = "public" | "private";

const LOCAL_ROOT = path.join(process.cwd(), ".data", "storage");

function supabase() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return {
    url: `${url}/storage/v1`,
    key,
    buckets: {
      public: process.env.SUPABASE_PUBLIC_BUCKET || "media",
      private: process.env.SUPABASE_PRIVATE_BUCKET || "private",
    } as Record<Bucket, string>,
  };
}

export function storageDriver(): "supabase" | "local" | null {
  if (supabase()) return "supabase";
  if (process.env.NODE_ENV !== "production") return "local";
  return null;
}

function requireDriver() {
  const d = storageDriver();
  if (!d) throw new NotConfiguredError("File storage (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)");
  return d;
}

/** Object keys we generate ourselves: folder/yyyymm/random.ext */
export function newObjectPath(folder: string, ext: string) {
  const d = new Date();
  const ym = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${folder}/${ym}/${crypto.randomBytes(12).toString("hex")}.${ext}`;
}

export function isSafeObjectPath(p: string) {
  return /^[a-z0-9-]+(\/[a-z0-9-]+)*\/[0-9]{6}\/[a-f0-9]{24}\.[a-z0-9]{2,5}$/.test(p);
}

export function publicUrl(objectPath: string) {
  const sb = supabase();
  if (sb) return `${sb.url}/object/public/${sb.buckets.public}/${objectPath}`;
  return `/api/media/${objectPath}`;
}

export async function putObject(bucket: Bucket, objectPath: string, body: Buffer, contentType: string) {
  const driver = requireDriver();
  if (driver === "supabase") {
    const sb = supabase()!;
    const res = await fetch(`${sb.url}/object/${sb.buckets[bucket]}/${objectPath}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${sb.key}`,
        apikey: sb.key,
        "content-type": contentType,
        "cache-control": "max-age=31536000",
        "x-upsert": "false",
      },
      body: new Uint8Array(body),
    });
    if (!res.ok) throw new Error(`Storage upload failed (${res.status})`);
    return;
  }
  const file = path.join(LOCAL_ROOT, bucket, objectPath);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, body, { flag: "wx" });
}

export async function getObject(bucket: Bucket, objectPath: string): Promise<Buffer | null> {
  if (!isSafeObjectPath(objectPath)) return null;
  const driver = requireDriver();
  if (driver === "supabase") {
    const sb = supabase()!;
    const res = await fetch(`${sb.url}/object/${sb.buckets[bucket]}/${objectPath}`, {
      headers: { authorization: `Bearer ${sb.key}`, apikey: sb.key },
      cache: "no-store",
    });
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw new Error(`Storage download failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
  try {
    return await fs.readFile(path.join(LOCAL_ROOT, bucket, objectPath));
  } catch {
    return null;
  }
}

/** Read only the prefix and the total stored size, independent of the browser's declaration. */
export async function readObjectHead(bucket: Bucket, objectPath: string, n = 64) {
  if (!isSafeObjectPath(objectPath)) return null;
  const driver = requireDriver();
  if (driver === "supabase") {
    const sb = supabase()!;
    const res = await fetch(`${sb.url}/object/${sb.buckets[bucket]}/${objectPath}`, {
      headers: { authorization: `Bearer ${sb.key}`, apikey: sb.key, range: `bytes=0-${n - 1}` },
      cache: "no-store",
    });
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw new Error(`Storage read failed (${res.status})`);
    const size = res.status === 206
      ? Number(res.headers.get("content-range")?.match(/^bytes 0-\d+\/(\d+)$/i)?.[1])
      : Number(res.headers.get("content-length") ?? NaN);
    const reader = res.body?.getReader();
    if (!reader) return null;
    try {
      if (!Number.isSafeInteger(size) || size < 0) throw new Error("Storage size unavailable");
      const bytes = Buffer.alloc(Math.min(n, size));
      let offset = 0;
      while (offset < bytes.length) {
        const { done, value } = await reader.read();
        if (done) throw new Error("Storage returned an incomplete prefix");
        offset += Buffer.from(value.buffer, value.byteOffset, value.byteLength).copy(bytes, offset);
      }
      return { bytes, size };
    } finally {
      await reader.cancel();
    }
  }
  try {
    const fh = await fs.open(path.join(LOCAL_ROOT, bucket, objectPath), "r");
    try {
      const buf = Buffer.alloc(n);
      const { bytesRead } = await fh.read(buf, 0, n, 0);
      return { bytes: buf.subarray(0, bytesRead), size: (await fh.stat()).size };
    } finally {
      await fh.close();
    }
  } catch {
    return null;
  }
}

export async function removeObjects(bucket: Bucket, objectPaths: string[]) {
  const paths = objectPaths.filter(isSafeObjectPath);
  if (!paths.length) return;
  const driver = requireDriver();
  if (driver === "supabase") {
    const sb = supabase()!;
    const res = await fetch(`${sb.url}/object/${sb.buckets[bucket]}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${sb.key}`, apikey: sb.key, "content-type": "application/json" },
      body: JSON.stringify({ prefixes: paths }),
    });
    if (!res.ok) throw new Error(`Storage delete failed (${res.status})`);
    return;
  }
  await Promise.all(paths.map((p) => fs.rm(path.join(LOCAL_ROOT, bucket, p), { force: true })));
}

/* ---------- Direct browser uploads (large files such as video) ---------- */

export function signLocalUpload(objectPath: string, expires: number) {
  return crypto.createHmac("sha256", signingKey("local-upload")).update(`${objectPath}:${expires}`).digest("base64url");
}

/**
 * A one-off URL the admin's browser PUTs a file to. Supabase signed upload URLs
 * expire after 2 hours and only allow that exact object path.
 */
export async function createDirectUpload(objectPath: string, contentType: string) {
  const driver = requireDriver();
  if (driver === "supabase") {
    const sb = supabase()!;
    const res = await fetch(`${sb.url}/object/upload/sign/${sb.buckets.public}/${objectPath}`, {
      method: "POST",
      headers: { authorization: `Bearer ${sb.key}`, apikey: sb.key, "content-type": "application/json", "x-upsert": "false" },
      body: "{}",
    });
    if (!res.ok) throw new Error(`Could not create upload URL (${res.status})`);
    const data = (await res.json()) as { url: string };
    return {
      url: `${sb.url}${data.url}`,
      headers: { "content-type": contentType, "cache-control": "max-age=31536000", "x-upsert": "false" },
    };
  }
  const expires = Date.now() + 15 * 60_000;
  const sig = signLocalUpload(objectPath, expires);
  return {
    url: `/api/admin/uploads/local?path=${encodeURIComponent(objectPath)}&expires=${expires}&sig=${sig}`,
    headers: { "content-type": contentType },
  };
}

/* ---------- Validation ---------- */

const SIGNATURES: { type: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { type: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: "image/webp", ext: "webp", test: (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" },
  { type: "image/avif", ext: "avif", test: (b) => b.toString("ascii", 4, 12) === "ftypavif" },
];

/** Detects the real image type from the file's bytes (never trusts the filename or browser MIME). */
export function sniffImage(buf: Buffer) {
  return SIGNATURES.find((s) => s.test(buf)) ?? null;
}

/** Real video type from the file's bytes: MP4/MOV ("ftyp" box) or WebM (EBML header). */
export function sniffVideo(buf: Buffer) {
  if (buf.length >= 12 && buf.toString("ascii", 4, 8) === "ftyp") return true;
  return buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
}

/** Photos go straight from the browser to storage, so they aren't limited by the server's request size. */
export const IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export function imageLimit(folder: string) {
  return folder === "gallery" || folder === "site" ? GALLERY_PHOTO_MAX_MB * 1024 * 1024 : IMAGE_MAX_BYTES;
}
export const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
export const SCREENSHOT_MAX_BYTES = 5 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 200 * 1024 * 1024;
export const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
