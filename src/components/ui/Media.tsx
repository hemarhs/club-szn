"use client";

import Image from "next/image";
import { useState } from "react";
import type { ImageItem, Resolved } from "@/lib/types";
import { cx } from "@/lib/format";
import s from "./Media.module.css";

type Tone = "plum" | "warm" | "neutral";

/** Small deterministic hash so each empty slot gets its own light composition. */
function seed(str = "") {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

interface PlaceholderProps {
  kind?: "Photo" | "Video" | "Poster" | "Cover" | "Image";
  path?: string;
  label?: string;
  /** Hide the file path (for decorative spots) */
  quiet?: boolean;
  tone?: Tone;
  className?: string;
  /** Extra top padding, e.g. to clear the fixed header on full-bleed covers */
  offsetTop?: string;
}

/**
 * An empty media slot, art-directed as a "light plate": abstract light, an
 * index number and a caption that clearly says it's a placeholder and which
 * file it expects. It never imitates a photograph.
 */
export function MediaPlaceholder({ kind = "Photo", path, label, quiet, tone = "neutral", className, offsetTop }: PlaceholderProps) {
  const r = seed(path ?? label ?? kind);
  const num = path?.match(/(\d+)\.\w+$/)?.[1];
  const style = {
    "--x1": `${15 + r * 60}%`,
    "--y1": `${20 + ((r * 7) % 1) * 50}%`,
    "--x2": `${80 - ((r * 13) % 1) * 55}%`,
    "--y2": `${60 + ((r * 3) % 1) * 35}%`,
    "--rot": `${Math.round(r * 360)}deg`,
    ...(offsetTop ? { paddingTop: offsetTop } : {}),
  } as React.CSSProperties;
  return (
    <div
      className={cx(s.placeholder, tone === "warm" && s.warm, className)}
      role="img"
      style={style}
      aria-label={`${kind} placeholder${label ? `: ${label}` : ""}`}
    >
      <span className={s.beam} aria-hidden />
      <span className={s.phIndex} aria-hidden>
        {num ?? "—"}
      </span>
      <div className={s.phCap}>
        <span className={s.phKind}>
          <i aria-hidden /> {kind} · placeholder
        </span>
        {!quiet && path && <span className={s.phPath}>public{path}</span>}
        {!quiet && label && <span className={s.phPath}>{label}</span>}
      </div>
    </div>
  );
}

export interface ArtSpec {
  title: string;
  accent?: "gold" | "violet";
  city?: string;
  /** Lighting only, no typography — for spots where the title is overlaid */
  bare?: boolean;
  /** Small line printed on the poster (e.g. the tagline) */
  line?: string;
}

/**
 * A designed campaign-poster cover shown until the real artwork is added.
 * Each accent has its own visual language (Diwali SZN: diya light and a
 * rangoli-like ring; default: violet stage light). Tagged as placeholder art.
 */
export function EventArt({ title, accent = "violet", city = "Chennai", path, compact, bare, line }: ArtSpec & { path?: string; compact?: boolean }) {
  const words = title.split(" ");
  const last = words.length > 1 ? words.pop() : null;
  return (
    <div className={cx(s.art, accent === "gold" ? s.ember : s.violet)} role="img" aria-label={`${title} cover (placeholder artwork)`}>
      <span className={s.artHalo} aria-hidden />
      <span className={s.artRing} aria-hidden />
      <span className={s.artRing2} aria-hidden />
      <span className={s.artCore} aria-hidden />
      <span className={s.artFloor} aria-hidden />
      {bare ? null : (
        <div className={s.artInner}>
          <div className={s.artTop}>
            <span>Club SZN presents</span>
            <span>{city}</span>
          </div>
          <p className={s.artTitle}>
            <span>{words.join(" ")}</span>
            {last && <em>{last}</em>}
          </p>
          <div className={s.artBottom}>
            <span>{line ?? (accent === "gold" ? "The festival of lights" : "It's social szn")}</span>
            <span>SZN.</span>
          </div>
        </div>
      )}
      {!compact && (
        <span className={s.artTag}>
          <span className={s.artTagLabel}>Placeholder artwork</span>
          {path && <span className={s.artTagPath}>public{path}</span>}
        </span>
      )}
    </div>
  );
}

interface SmartImageProps {
  item: Resolved<ImageItem>;
  sizes: string;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
  placeholderKind?: PlaceholderProps["kind"];
  quiet?: boolean;
  tone?: Tone;
  quality?: number;
  offsetTop?: string;
  /** When the file is missing, render designed event art instead of a plain slot */
  art?: ArtSpec & { compact?: boolean };
}

/**
 * Fills its (positioned) parent. Shows the real photo when the file
 * exists, otherwise a labelled placeholder.
 */
export function SmartImage({
  item,
  sizes,
  priority,
  className,
  imgClassName,
  placeholderKind = "Photo",
  quiet,
  tone,
  quality,
  offsetTop,
  art,
}: SmartImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!item.available || failed) {
    return (
      <div className={cx(s.fill, className)}>
        {art ? (
          <EventArt {...art} path={quiet ? undefined : item.src} />
        ) : (
          <MediaPlaceholder kind={placeholderKind} path={item.src} quiet={quiet} tone={tone} offsetTop={offsetTop} />
        )}
      </div>
    );
  }

  return (
    <div className={cx(s.fill, !loaded && "media-shimmer", className)}>
      <Image
        src={item.src}
        alt={item.alt}
        style={{ objectPosition: item.objectPosition }}
        fill
        sizes={sizes}
        priority={priority}
        quality={quality}
        className={cx(s.img, !loaded && s.loading, imgClassName)}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
