"use client";

import { useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import type { MediaItem, Resolved } from "@/lib/types";
import type { TileShape } from "@/lib/gallery";
import { SmartImage, MediaPlaceholder } from "@/components/ui/Media";
import { Play } from "@/components/ui/Icons";
import { cx } from "@/lib/format";
import { Lightbox } from "./Lightbox";
import s from "./GalleryGrid.module.css";

interface Props {
  items: Resolved<MediaItem>[];
  tone?: "plum" | "warm" | "neutral";
  /** Show only the first N tiles (the lightbox still browses all) */
  limit?: number;
  label?: string;
  /** Layout rhythm, repeated. Defaults to each item's own orientation. */
  pattern?: TileShape[];
}

const SIZES: Record<TileShape, string> = {
  feature: "(min-width: 760px) 50vw, 100vw",
  wide: "100vw",
  landscape: "(min-width: 760px) 50vw, 100vw",
  portrait: "(min-width: 760px) 25vw, 50vw",
  square: "(min-width: 760px) 25vw, 50vw",
};

// Wait until the tile approaches the viewport before requesting video metadata.
function VideoPreview({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const nearby = useInView(ref, { once: true, margin: "300px" });
  return (
    <video ref={ref} className={s.videoThumb} src={nearby ? `${src}#t=0.5` : undefined} preload="metadata" muted playsInline aria-hidden />
  );
}

/**
 * Art-directed masonry: mixed frame sizes on a 12-column grid, image
 * fades on scroll, hover captions, and a full-screen viewer.
 */
export function GalleryGrid({ items, tone = "neutral", limit, label = "Gallery", pattern }: Props) {
  const [index, setIndex] = useState<number | null>(null);
  const reduce = useReducedMotion();
  const shown = typeof limit === "number" ? items.slice(0, limit) : items;

  return (
    <>
      <ul className={s.grid} aria-label={label}>
        {shown.map((item, i) => {
          const shape: TileShape = (pattern ? pattern[i % pattern.length] : item.orientation) ?? "portrait";
          const n = String(i + 1).padStart(2, "0");
          const name = item.type === "image" ? item.alt : item.title ?? "Video";
          return (
            <motion.li
              key={`${item.src}-${i}`}
              className={cx(s.tile, s[shape])}
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true, margin: "0px 0px 100px 0px" }}
              transition={reduce ? { duration: 0 } : { duration: 0.4, delay: (i % 4) * 0.03 }}
            >
              <button
                type="button"
                className={s.btn}
                onClick={() => setIndex(i)}
                aria-label={`Open ${name}${item.available ? "" : " (placeholder)"}`}
                data-cursor={item.type === "video" ? "Play" : "View"}
              >
                <div className={s.inner}>
                  {item.type === "image" ? (
                    <SmartImage item={item} tone={tone} sizes={SIZES[shape]} />
                  ) : item.poster && item.available ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.poster} alt="" loading="lazy" className={s.videoThumb} />
                  ) : item.available ? (
                    <VideoPreview src={item.src} />
                  ) : (
                    <MediaPlaceholder kind="Video" path={item.src} tone={tone} />
                  )}
                </div>
                {item.type === "video" && (
                  <span className={s.play} aria-hidden>
                    <span className={s.playCircle}>
                      <Play />
                    </span>
                    <span className={s.playLabel}>Play film</span>
                  </span>
                )}
                <span className={s.cap} aria-hidden>
                  <span>{n}</span>
                  <span>{item.type === "video" ? "Film" : "Photo"} — view</span>
                </span>
              </button>
            </motion.li>
          );
        })}
      </ul>
      <Lightbox items={items} index={index} onClose={() => setIndex(null)} onIndex={setIndex} />
    </>
  );
}
