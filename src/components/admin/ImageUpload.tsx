"use client";

import { useState } from "react";
import { ACCEPT_IMAGES, uploadDirect } from "./directUpload";
import s from "./admin.module.css";

/**
 * Uploads an image to storage as soon as it's chosen and keeps the resulting
 * URL in a hidden input, so the surrounding form saves it with everything else.
 */
export function ImageUpload({
  name,
  folder,
  defaultValue,
  label,
  help,
  pathName,
  aspect = "4 / 5",
  allowPath = true,
}: {
  name: string;
  folder: "events" | "gallery" | "merchant" | "brand";
  defaultValue?: string | null;
  label: string;
  help?: string;
  /** Optional hidden input that receives the storage object path */
  pathName?: string;
  aspect?: string;
  allowPath?: boolean;
}) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pct, setPct] = useState(0);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    setPct(0);
    try {
      const r = await uploadDirect(file, folder, setPct);
      if (r.kind !== "image") throw new Error("Choose an image.");
      setUrl(r.url);
      setPath(r.path);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.field}>
      <span className={s.label}>{label}</span>
      <div style={{ display: "grid", gridTemplateColumns: "96px 1fr", gap: 12, alignItems: "start" }}>
        <div className={s.mediaThumb} style={{ aspectRatio: aspect }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url ? <img src={url} alt="" /> : <span>None</span>}
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <input
            className={s.input}
            type="file"
            accept={ACCEPT_IMAGES}
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
          {allowPath && (
            <input
              className={s.input}
              placeholder="…or a path like /assets/events/x/poster.jpg"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setPath("");
              }}
              aria-label={`${label} URL`}
            />
          )}
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {busy && <span className={s.help}>Uploading… {pct}%</span>}
            {url && !busy && (
              <button type="button" className={`${s.btn} ${s.sm} ${s.ghost}`} onClick={() => (setUrl(""), setPath(""))}>
                Remove
              </button>
            )}
          </div>
          {help && <span className={s.help}>{help}</span>}
          {error && <span className={s.fieldError}>{error}</span>}
        </div>
      </div>
      <input type="hidden" name={name} value={url} />
      {pathName && <input type="hidden" name={pathName} value={path} />}
    </div>
  );
}
