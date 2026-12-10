import { z } from "zod";
import { authorize } from "@/server/auth";
import { db } from "@/server/db";
import { getObject, sniffImage } from "@/server/storage";

/** Streams a customer's private payment screenshot to an admin who may see payments. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await authorize("payments.view");
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
  const [p] = await db()<{ screenshot_path: string | null }[]>`select screenshot_path from payments where id = ${id}`;
  if (!p?.screenshot_path) return new Response("Not found", { status: 404 });
  const buf = await getObject("private", p.screenshot_path);
  if (!buf) return new Response("Not found", { status: 404 });
  const kind = sniffImage(buf);
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": kind?.type ?? "application/octet-stream",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
}
