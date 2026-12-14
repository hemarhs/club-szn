import { NextResponse } from "next/server";
import { boundedBody, BodyTooLarge } from "@/server/bounded-body";
import { authorize } from "@/server/auth";
import { toResult } from "@/server/errors";
import { IMAGE_MAX_BYTES, newObjectPath, publicUrl, putObject, sniffImage } from "@/server/storage";
import { UPLOAD_FOLDERS as FOLDERS } from "./folders";

/** Server-side upload kept for small files and scripts; the admin UI uploads directly to storage (see ./sign). */
const SERVER_MAX_BYTES = 4 * 1024 * 1024;

/** Admin image upload through the server. Images only, type checked from file bytes. */
export async function POST(req: Request) {
  try {
    await authorize();
    const form = await boundedBody(req, SERVER_MAX_BYTES + 64 * 1024).formData();
    const folder = String(form.get("folder") ?? "");
    const perm = FOLDERS[folder];
    if (!perm) return NextResponse.json({ ok: false, error: "Unknown upload type." }, { status: 400 });
    await authorize(perm);
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ ok: false, error: "Choose an image." }, { status: 400 });
    if (file.size > Math.min(IMAGE_MAX_BYTES, SERVER_MAX_BYTES)) return NextResponse.json({ ok: false, error: "Images must be 4 MB or smaller here." }, { status: 413 });
    const buf = Buffer.from(await file.arrayBuffer());
    const kind = sniffImage(buf);
    if (!kind) return NextResponse.json({ ok: false, error: "Use a JPG, PNG, WebP or AVIF image." }, { status: 415 });
    const path = newObjectPath(folder, kind.ext);
    await putObject("public", path, buf, kind.type);
    return NextResponse.json({ ok: true, path, url: publicUrl(path) });
  } catch (e) {
    if (e instanceof BodyTooLarge) return NextResponse.json({ ok: false, error: "Upload too large." }, { status: 413 });
    const r = toResult(e);
    return NextResponse.json(r, { status: !r.ok && (r.code === "forbidden" || r.code === "unauthenticated") ? 403 : 400 });
  }
}
