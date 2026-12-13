"use client";

/** Browser side of admin uploads: sign → PUT straight to storage (with progress) → confirm. */

export type UploadFolder = "events" | "gallery" | "merchant" | "brand" | "site";
export type Uploaded = { url: string; path: string; kind: "image" | "video" };

const EXT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/** The file's type, from the browser or, if it gives none, from the extension (case-insensitive: .JPEG works). */
export function fileType(file: File) {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "heic" || ext === "heif" || /image\/hei[cf]/i.test(file.type)) {
    throw new Error("HEIC photos can't be shown in most browsers. On iPhone, export as JPG (or set Camera → Formats → Most Compatible) and upload again.");
  }
  if (file.type && file.type !== "application/octet-stream") return file.type === "image/jpg" ? "image/jpeg" : file.type;
  return EXT_TYPES[ext] ?? "";
}

/** Reads a JSON reply, turning HTML/text error pages (e.g. "Request Entity Too Large") into readable messages. */
export async function readReply<T extends { ok: boolean; error?: string }>(res: Response): Promise<T> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    if (res.status === 413) throw new Error("This file is too large to upload.");
    if (res.status === 401 || res.status === 403) throw new Error("Your session has ended. Sign in again and retry.");
    if (res.status >= 500) throw new Error(`The server had a problem (${res.status}). Please try again.`);
    throw new Error(`Upload failed (${res.status}).`);
  }
}

function put(url: string, headers: Record<string, string>, file: File, onProgress?: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = "";
      try {
        msg = (JSON.parse(xhr.responseText) as { message?: string; error?: string }).message ?? "";
      } catch {}
      if (xhr.status === 413 || /maximum allowed size|too large/i.test(msg)) {
        return reject(new Error("Storage refused the file as too large. Raise the bucket's file size limit in Supabase → Storage → media → Edit bucket."));
      }
      reject(new Error(`Storage upload failed (${xhr.status}${msg ? `: ${msg}` : ""}).`));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    xhr.send(file);
  });
}

export async function uploadDirect(file: File, folder: UploadFolder, onProgress?: (pct: number) => void): Promise<Uploaded> {
  const contentType = fileType(file);
  const signRes = await fetch("/api/admin/uploads/sign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ folder, contentType, size: file.size }),
  });
  const signed = await readReply<{ ok: boolean; error?: string; url: string; path: string; kind: "image" | "video"; upload: { url: string; headers: Record<string, string> } }>(signRes);
  if (!signed.ok) throw new Error(signed.error ?? "Upload refused.");

  await put(signed.upload.url, signed.upload.headers, file, onProgress);

  const check = await readReply<{ ok: boolean; error?: string }>(
    await fetch("/api/admin/uploads/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: signed.path }) }),
  );
  if (!check.ok) throw new Error(check.error ?? "The upload couldn't be checked.");
  return { url: signed.url, path: signed.path, kind: signed.kind };
}

export const ACCEPT_IMAGES = "image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.jfif,.png,.webp,.avif";
export const ACCEPT_MEDIA = `${ACCEPT_IMAGES},video/mp4,video/webm,video/quicktime,.mp4,.m4v,.webm,.mov`;
