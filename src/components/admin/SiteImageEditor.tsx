"use client";

import { useState } from "react";
import { saveSiteImageAction } from "@/app/admin/actions/settings";
import type { SiteImage, SiteSlot } from "@/lib/siteImages";
import { ActionForm } from "./ActionForm";
import { ACCEPT_IMAGES, uploadDirect } from "./directUpload";
import s from "./admin.module.css";

type Props = {
  slot: { id: SiteSlot; label: string; ratio: string; mobile?: string };
  saved: SiteImage | null;
  url: string;
};

export function SiteImageEditor({ slot, saved, url }: Props) {
  const [image, setImage] = useState(saved);
  const [src, setSrc] = useState(url);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const busy = progress !== null;
  const changed = image?.path !== saved?.path || image?.alt !== saved?.alt || image?.x !== saved?.x || image?.y !== saved?.y;

  async function upload(file: File) {
    setError("");
    setProgress(0);
    try {
      const result = await uploadDirect(file, "site", setProgress);
      setSrc(result.url);
      setImage({ path: result.path, alt: "", x: 50, y: 50 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Try again.");
    } finally {
      setProgress(null);
    }
  }

  function preview(ratio: string, height = 170) {
    return (
      <div className={s.mediaThumb} style={{ aspectRatio: ratio, width: `calc(${height}px * ${ratio})`, maxWidth: "100%" }}>
        {image ? (
          <img src={src} alt="" style={{ position: "absolute", inset: 0, objectPosition: `${image.x}% ${image.y}%` }} />
        ) : <span>{ratio.replace(" / ", ":")}</span>}
      </div>
    );
  }

  return (
    <ActionForm className={`${s.form} ${s.siteImageForm}`} action={saveSiteImageAction} submitLabel={image || !saved ? "Save photo" : "Confirm removal"} submitDisabled={busy || !changed}>
      <input type="hidden" name="slot" value={slot.id} />
      <input type="hidden" name="path" value={image?.path ?? ""} />
      <div className={s.cropPreviews}>
        {preview(slot.ratio)}
        {slot.mobile && preview(slot.mobile, slot.id === "hero" ? 170 : 110)}
      </div>
      <label className={s.field}>
        <span className={s.label}>{busy ? `Uploading… ${progress}%` : image ? "Replace photo" : "Upload photo"} · {slot.ratio.replace(" / ", ":")} recommended</span>
        <input type="file" className={s.input} aria-label={slot.label} accept={ACCEPT_IMAGES} disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) upload(file);
            event.target.value = "";
          }} />
      </label>
      {error && <span role="alert" className={s.fieldError}>{error}</span>}
      {image && (
        <>
          <div className={s.formGrid}>
            {(["x", "y"] as const).map((axis) => (
              <label className={s.field} key={axis}>
                <span className={s.label}>{axis === "x" ? "Horizontal" : "Vertical"} position · {image[axis]}%</span>
                <input type="range" min="0" max="100" name={axis} value={image[axis]} disabled={busy}
                  onChange={(event) => setImage({ ...image, [axis]: event.target.valueAsNumber })} />
              </label>
            ))}
          </div>
          <label className={s.field}>
            <span className={s.label}>Image description</span>
            <input name="alt" className={s.input} maxLength={160} value={image.alt} disabled={busy}
              onChange={(event) => setImage({ ...image, alt: event.target.value })} />
          </label>
        </>
      )}
      {(image || changed) && <div className={s.headActions}>
        {image && <button type="button" className={s.btn} disabled={busy} onClick={() => { setImage(null); setError(""); }}>Remove</button>}
        {changed && <button type="button" className={s.btn} disabled={busy} onClick={() => { setImage(saved); setSrc(url); setError(""); }}>Undo changes</button>}
      </div>}
    </ActionForm>
  );
}
