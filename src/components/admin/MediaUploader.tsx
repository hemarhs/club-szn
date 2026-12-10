"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { FormAction } from "./ActionForm";
import s from "./admin.module.css";

/** Upload many photos (or videos) at once. Each file becomes a gallery item, published or kept as draft. */
export function MediaUploader({ eventId, addMedia }: { eventId: string; addMedia: FormAction }) {
  const router = useRouter();
  const [publish, setPublish] = useState(false);
  const [log, setLog] = useState<{ name: string; state: "uploading" | "done" | "error"; msg?: string }[]>([]);
  const busy = log.some((l) => l.state === "uploading");

  async function one(file: File) {
    const set = (state: "uploading" | "done" | "error", msg?: string) =>
      setLog((l) => l.map((x) => (x.name === file.name ? { ...x, state, msg } : x)));
    try {
      let url: string;
      let path: string;
      const isVideo = file.type.startsWith("video/");
      if (isVideo) {
        const r = await fetch("/api/admin/uploads/sign", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ contentType: file.type, size: file.size }),
        });
        const d = (await r.json()) as { ok: boolean; error?: string; url: string; path: string; upload: { url: string; headers: Record<string, string> } };
        if (!d.ok) throw new Error(d.error ?? "Upload refused");
        const put = await fetch(d.upload.url, { method: "PUT", headers: d.upload.headers, body: file });
        if (!put.ok) throw new Error(`Storage upload failed (${put.status})`);
        url = d.url;
        path = d.path;
      } else {
        if (file.size > 8 * 1024 * 1024) throw new Error("Larger than 8 MB");
        const fd = new FormData();
        fd.set("file", file);
        fd.set("folder", "gallery");
        const r = await fetch("/api/admin/uploads", { method: "POST", body: fd });
        const d = (await r.json()) as { ok: boolean; error?: string; url: string; path: string };
        if (!d.ok) throw new Error(d.error ?? "Upload failed");
        url = d.url;
        path = d.path;
      }
      const fd = new FormData();
      fd.set("event_id", eventId);
      fd.set("kind", isVideo ? "video" : "image");
      fd.set("url", url);
      fd.set("storage_path", path);
      fd.set("orientation", "");
      if (publish) fd.set("publish", "on");
      const res = await addMedia(fd);
      if (!res.ok) throw new Error(res.error);
      set("done");
    } catch (e) {
      set("error", e instanceof Error ? e.message : "Failed");
    }
  }

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 40);
    setLog(list.map((f) => ({ name: f.name, state: "uploading" as const })));
    for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(one));
    router.refresh();
  }

  return (
    <div className={s.form}>
      <label className={s.field}>
        <span className={s.label}>Photos (JPG, PNG, WebP up to 8 MB) or videos (MP4/WebM/MOV up to 200 MB)</span>
        <input
          className={s.input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime"
          disabled={busy}
          onChange={(e) => {
            handle(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      <label className={s.check}>
        <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Publish immediately (otherwise saved as drafts to review)
      </label>
      {log.length > 0 && (
        <ul className={s.feed} style={{ border: "1px solid var(--a-line)", borderRadius: 4 }}>
          {log.map((l) => (
            <li key={l.name}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{l.name}</span>
              <span className={s.pill} data-tone={l.state === "done" ? "ok" : l.state === "error" ? "bad" : "warn"}>
                {l.state === "uploading" ? "Uploading" : l.state === "done" ? "Added" : l.msg}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
