import { NextResponse } from "next/server";
import { BodyTooLarge, boundedBody } from "@/server/bounded-body";
import { authorize } from "@/server/auth";
import { safeEqual } from "@/server/crypto";
import { UPLOAD_FOLDERS } from "../folders";
import { imageLimit, isSafeObjectPath, putObject, signLocalUpload, storageDriver, VIDEO_MAX_BYTES } from "@/server/storage";

/** Development-only stand-in for Supabase signed uploads (local storage driver). */
export async function PUT(req: Request) {
  if (storageDriver() !== "local") return new NextResponse("Not found", { status: 404 });
  const u = new URL(req.url);
  const path = u.searchParams.get("path") ?? "";
  try {
    await authorize(UPLOAD_FOLDERS[path.split("/")[0]] ?? "gallery.manage");
  } catch {
    return new NextResponse("Forbidden", { status: 403 });
  }
  const expires = Number(u.searchParams.get("expires"));
  const sig = u.searchParams.get("sig") ?? "";
  if (!isSafeObjectPath(path) || !expires || expires < Date.now() || !safeEqual(sig, signLocalUpload(path, expires))) {
    return new NextResponse("Invalid upload URL", { status: 403 });
  }
  const folder = path.split("/")[0];
  const limit = folder === "gallery" && /\.(mp4|webm|mov)$/.test(path) ? VIDEO_MAX_BYTES : imageLimit(folder);
  try {
    const buf = Buffer.from(await boundedBody(req, limit).arrayBuffer());
    await putObject("public", path, buf, req.headers.get("content-type") ?? "application/octet-stream");
  } catch (error) {
    if (error instanceof BodyTooLarge) return new NextResponse("Too large", { status: 413 });
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return new NextResponse("Already uploaded", { status: 409 });
    throw error;
  }
  return NextResponse.json({ ok: true });
}
