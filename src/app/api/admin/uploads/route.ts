import { NextResponse } from "next/server";
import { authorize } from "@/server/auth";
import { toResult } from "@/server/errors";
import { IMAGE_MAX_BYTES, newObjectPath, publicUrl, putObject, sniffImage } from "@/server/storage";
import type { Permission } from "@/lib/permissions";

const FOLDERS: Record<string, Permission> = {
  events: "events.manage",
  gallery: "gallery.manage",
  merchant: "settings.manage",
  brand: "settings.manage",
};

/** Admin image upload (posters, covers, gallery photos, merchant QR). Images only, ≤ 8 MB, type checked from file bytes. */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const folder = String(form.get("folder") ?? "");
    const perm = FOLDERS[folder];
    if (!perm) return NextResponse.json({ ok: false, error: "Unknown upload type." }, { status: 400 });
    await authorize(perm);
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ ok: false, error: "Choose an image." }, { status: 400 });
    if (file.size > IMAGE_MAX_BYTES) return NextResponse.json({ ok: false, error: "Images must be 8 MB or smaller." }, { status: 413 });
    const buf = Buffer.from(await file.arrayBuffer());
    const kind = sniffImage(buf);
    if (!kind) return NextResponse.json({ ok: false, error: "Use a JPG, PNG, WebP or AVIF image." }, { status: 415 });
    const path = newObjectPath(folder, kind.ext);
    await putObject("public", path, buf, kind.type);
    return NextResponse.json({ ok: true, path, url: publicUrl(path) });
  } catch (e) {
    const r = toResult(e);
    return NextResponse.json(r, { status: !r.ok && (r.code === "forbidden" || r.code === "unauthenticated") ? 403 : 400 });
  }
}
