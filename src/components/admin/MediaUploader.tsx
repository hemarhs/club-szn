"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { GALLERY_PHOTO_MAX_MB } from "@/lib/gallery";
import type { FormAction } from "./ActionForm";
import { ACCEPT_MEDIA, uploadDirect } from "./directUpload";
import s from "./admin.module.css";

type Row = { id: number; name: string; state: "waiting" | "uploading" | "done" | "error"; pct: number; msg?: string };

const MAX_FILES = 60;
const PARALLEL = 3;

/** Upload many photos (or videos) at once. Each file goes straight to storage and becomes a gallery item. */
export function MediaUploader({ eventId, addMedia }: { eventId: string; addMedia: FormAction }) {
  const router = useRouter();
  const [publish, setPublish] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const busy = rows.some((r) => r.state === "uploading" || r.state === "waiting");
  const done = rows.filter((r) => r.state === "done").length;
  const failed = rows.filter((r) => r.state === "error").length;

  const update = (id: number, patch: Partial<Row>) => setRows((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  async function one(file: File, id: number) {
    update(id, { state: "uploading", pct: 0 });
    try {
      const up = await uploadDirect(file, "gallery", (pct) => update(id, { pct }));
      const fd = new FormData();
      fd.set("event_id", eventId);
      fd.set("kind", up.kind);
      fd.set("url", up.url);
      fd.set("storage_path", up.path);
      fd.set("orientation", "");
      if (publish) fd.set("publish", "on");
      const res = await addMedia(fd);
      if (!res.ok) throw new Error(res.error);
      update(id, { state: "done", pct: 100 });
    } catch (e) {
      update(id, { state: "error", msg: e instanceof Error ? e.message : "Failed" });
    }
  }

  async function handle(files: FileList | File[] | null) {
    if (!files || !files.length || busy) return;
    const list = Array.from(files).slice(0, MAX_FILES);
    const start = Date.now();
    const queue = list.map((f, i) => ({ file: f, id: start + i }));
    setRows(queue.map(({ file, id }) => ({ id, name: file.name, state: "waiting" as const, pct: 0 })));
    let next = 0;
    const worker = async () => {
      while (next < queue.length) {
        const job = queue[next++];
        await one(job.file, job.id);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
    router.refresh();
  }

  return (
    <div className={s.form}>
      <div
        className={s.field}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          handle(e.dataTransfer.files);
        }}
        style={{ border: `1px dashed ${drag ? "var(--a-accent, #a98bff)" : "var(--a-line)"}`, borderRadius: 4, padding: 16 }}
      >
        <span className={s.label}>Photos (JPG, PNG, WebP, AVIF up to {GALLERY_PHOTO_MAX_MB} MB) or videos (MP4, WebM, MOV up to 200 MB)</span>
        <span className={s.help}>Select several files at once (Ctrl or Shift + click), or drag them here. Up to {MAX_FILES} per batch.</span>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          <button type="button" className={`${s.btn} ${s.sm}`} disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Uploading…" : "Choose photos or videos"}
          </button>
          {rows.length > 0 && (
            <span className={s.help}>
              {done} of {rows.length} added{failed ? ` · ${failed} failed` : ""}
            </span>
          )}
        </div>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT_MEDIA}
          hidden
          onChange={(e) => {
            handle(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <label className={s.check}>
        <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Publish immediately (otherwise saved as drafts to review)
      </label>
      {rows.length > 0 && (
        <ul className={s.feed} style={{ border: "1px solid var(--a-line)", borderRadius: 4 }}>
          {rows.map((r) => (
            <li key={r.id} style={{ alignItems: "center" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{r.name}</span>
              <span className={s.pill} data-tone={r.state === "done" ? "ok" : r.state === "error" ? "bad" : "warn"} style={{ whiteSpace: "normal", textAlign: "right" }}>
                {r.state === "waiting" ? "Waiting" : r.state === "uploading" ? `Uploading ${r.pct}%` : r.state === "done" ? (publish ? "Published" : "Added as draft") : r.msg}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
