import { NextResponse } from "next/server";
import { GALLERY_PHOTO_MAX_MB } from "@/lib/gallery";
import { authorize } from "@/server/auth";
import { toResult } from "@/server/errors";
import { IMAGE_MAX_BYTES, IMAGE_TYPES, VIDEO_MAX_BYTES, VIDEO_TYPES, createDirectUpload, newObjectPath, publicUrl } from "@/server/storage";
import { UPLOAD_FOLDERS } from "../folders";

/**
 * Step 1 of an admin upload: after checking the admin's permission, file type and size,
 * return a one-off signed URL so the browser sends the file straight to storage.
 * (Files never pass through the server, so Vercel's ~4.5 MB request limit doesn't apply.)
 * Step 2 is /api/admin/uploads/confirm, which checks the stored bytes.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { folder?: string; contentType?: string; size?: number };
    const folder = String(body.folder ?? "");
    const perm = UPLOAD_FOLDERS[folder];
    if (!perm) return NextResponse.json({ ok: false, error: "Unknown upload type." }, { status: 400 });
    await authorize(perm);

    const type = String(body.contentType ?? "");
    const size = Number(body.size ?? 0);
    const imageExt = IMAGE_TYPES[type];
    const videoExt = folder === "gallery" ? VIDEO_TYPES[type] : undefined;
    if (!imageExt && !videoExt) {
      const msg = folder === "gallery" ? "Use a JPG, PNG, WebP or AVIF photo, or an MP4, WebM or MOV video." : "Use a JPG, PNG, WebP or AVIF image.";
      return NextResponse.json({ ok: false, error: msg }, { status: 415 });
    }
    if (!Number.isSafeInteger(size) || size <= 0) return NextResponse.json({ ok: false, error: "The file is empty or has an invalid size." }, { status: 400 });
    const imageMaxBytes = folder === "gallery" || folder === "site" ? GALLERY_PHOTO_MAX_MB * 1024 * 1024 : IMAGE_MAX_BYTES;
    if (imageExt && size > imageMaxBytes) {
      return NextResponse.json({ ok: false, error: `Photos must be ${imageMaxBytes / (1024 * 1024)} MB or smaller.` }, { status: 413 });
    }
    if (videoExt && size > VIDEO_MAX_BYTES) return NextResponse.json({ ok: false, error: "Videos must be 200 MB or smaller." }, { status: 413 });

    const path = newObjectPath(folder, (imageExt ?? videoExt)!);
    const upload = await createDirectUpload(path, type);
    return NextResponse.json({ ok: true, path, url: publicUrl(path), kind: imageExt ? "image" : "video", upload });
  } catch (e) {
    const r = toResult(e);
    return NextResponse.json(r, { status: !r.ok && (r.code === "forbidden" || r.code === "unauthenticated") ? 403 : 400 });
  }
}
