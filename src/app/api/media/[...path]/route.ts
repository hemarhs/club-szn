import { getObject, isSafeObjectPath, storageDriver } from "@/server/storage";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/** Development only: serves files from the local storage driver's public bucket. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (storageDriver() !== "local") return new Response("Not found", { status: 404 });
  const p = (await params).path.join("/");
  if (!isSafeObjectPath(p)) return new Response("Not found", { status: 404 });
  const buf = await getObject("public", p);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": TYPES[p.split(".").pop() ?? ""] ?? "application/octet-stream",
      "cache-control": "public, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}
