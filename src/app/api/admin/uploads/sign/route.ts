import { NextResponse } from "next/server";
import { authorize } from "@/server/auth";
import { toResult } from "@/server/errors";
import { VIDEO_MAX_BYTES, VIDEO_TYPES, createDirectUpload, newObjectPath, publicUrl } from "@/server/storage";

/** Gallery videos are too large to pass through the server, so the browser uploads them straight to storage. */
export async function POST(req: Request) {
  try {
    await authorize("gallery.manage");
    const body = (await req.json()) as { contentType?: string; size?: number };
    const ext = VIDEO_TYPES[body.contentType ?? ""];
    if (!ext) return NextResponse.json({ ok: false, error: "Use an MP4, WebM or MOV video." }, { status: 415 });
    if (!body.size || body.size > VIDEO_MAX_BYTES) {
      return NextResponse.json({ ok: false, error: "Videos must be 200 MB or smaller." }, { status: 413 });
    }
    const path = newObjectPath("gallery", ext);
    const upload = await createDirectUpload(path, body.contentType!);
    return NextResponse.json({ ok: true, path, url: publicUrl(path), upload });
  } catch (e) {
    const r = toResult(e);
    return NextResponse.json(r, { status: 400 });
  }
}
