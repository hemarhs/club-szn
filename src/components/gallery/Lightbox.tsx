"use client";

import Image from "next/image";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MediaItem, Resolved } from "@/lib/types";
import { MediaPlaceholder } from "@/components/ui/Media";
import { ArrowLeft, ArrowRight, Close } from "@/components/ui/Icons";
import { lockScroll } from "@/lib/scrollLock";
import s from "./Lightbox.module.css";

interface Props {
  items: Resolved<MediaItem>[];
  index: number | null;
  onClose: () => void;
  onIndex: (i: number) => void;
}

/** Full-screen photo/video viewer: keyboard, swipe and focus handling. */
export function Lightbox({ items, index, onClose, onIndex }: Props) {
  const [dir, setDir] = useState(0);
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const open = index !== null;
  const count = items.length;

  useEffect(() => setMounted(true), []);

  const go = useCallback(
    (delta: number) => {
      if (index === null || count < 2) return;
      setDir(delta);
      onIndex((index + delta + count) % count);
    },
    [index, count, onIndex],
  );

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement;
    const unlock = lockScroll();
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Tab") {
        // keep focus inside the dialog
        const root = document.getElementById("szn-lightbox");
        const els = root ? Array.from(root.querySelectorAll<HTMLElement>("button, video, a[href]")) : [];
        if (!els.length) return;
        const i = els.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          els[els.length - 1].focus();
        } else if (!e.shiftKey && i === els.length - 1) {
          e.preventDefault();
          els[0].focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
      lastFocus.current?.focus?.();
    };
  }, [open, onClose, go]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60 || info.velocity.x < -400) go(1);
    else if (info.offset.x > 60 || info.velocity.x > 400) go(-1);
  };

  if (!mounted) return null;
  const item = index !== null ? items[index] : null;

  return createPortal(
    <AnimatePresence>
      {open && item && (
        <motion.div
          id="szn-lightbox"
          className={s.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="Media viewer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className={s.bar}>
            <span>
              {String(index! + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
            </span>
            <button ref={closeRef} type="button" className={s.close} onClick={onClose} aria-label="Close viewer">
              <Close />
            </button>
          </div>

          <div className={s.stage}>
            {count > 1 && (
              <>
                <button type="button" className={`${s.nav} ${s.prev}`} onClick={() => go(-1)} aria-label="Previous">
                  <ArrowLeft />
                </button>
                <button type="button" className={`${s.nav} ${s.next}`} onClick={() => go(1)} aria-label="Next">
                  <ArrowRight />
                </button>
              </>
            )}
            <AnimatePresence initial={false} custom={dir} mode="popLayout">
              <motion.div
                key={index}
                className={s.item}
                custom={dir}
                initial={{ opacity: 0, x: dir * 80 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -80 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                drag={count > 1 ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.25}
                onDragEnd={onDragEnd}
              >
                {!item.available ? (
                  <div className={s.phBox}>
                    <MediaPlaceholder kind={item.type === "video" ? "Video" : "Photo"} path={item.src} />
                  </div>
                ) : item.type === "image" ? (
                  <div className={s.frame}>
                    <Image src={item.src} alt={item.alt} fill sizes="100vw" className={s.img} quality={90} draggable={false} />
                  </div>
                ) : (
                  <video
                    className={s.video}
                    src={item.src}
                    poster={item.poster}
                    controls
                    autoPlay
                    playsInline
                    preload="metadata"
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className={s.caption}>
            {item.type === "image" ? item.caption ?? item.alt : item.title}
            {!item.available && <span className={s.hint}>Placeholder: real media not added yet</span>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
