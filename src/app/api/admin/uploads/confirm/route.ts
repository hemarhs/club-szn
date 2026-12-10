import { NextResponse } from "next/server";
import { authorize } from "@/server/auth";
import { toResult } from "@/server/errors";
import { isSafeObjectPath, readObjectHead, removeObjects, sniffImage, sniffVideo } from "@/server/storage";
import { UPLOAD_FOLDERS } from "../folders";

/**
 * Step 2 of an admin upload: check the bytes that actually landed in storage.
 * The browser's file name and MIME type are never trusted; anything that isn't
 * a real image (or, for the gallery, a real video) is deleted again.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { path?: string };
    const path = String(body.path ?? "");
    const folder = path.split("/")[0];
    const perm = UPLOAD_FOLDERS[folder];
    if (!perm || !isSafeObjectPath(path)) return NextResponse.json({ ok: false, error: "Unknown upload." }, { status: 400 });
    await authorize(perm);

    const head = await readObjectHead("public", path, 64);
    if (!head?.length) return NextResponse.json({ ok: false, error: "The upload didn't arrive. Please try again." }, { status: 404 });
    const isVideoPath = /\.(mp4|webm|mov)$/.test(path);
    const ok = isVideoPath ? folder === "gallery" && sniffVideo(head) : Boolean(sniffImage(head));
    if (!ok) {
      await removeObjects("public", [path]).catch(() => {});
      return NextResponse.json(
        { ok: false, error: isVideoPath ? "That file isn't a valid MP4, WebM or MOV video." : "That file isn't a valid JPG, PNG, WebP or AVIF image." },
        { status: 415 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    const r = toResult(e);
    return NextResponse.json(r, { status: !r.ok && (r.code === "forbidden" || r.code === "unauthenticated") ? 403 : 400 });
  }
}
