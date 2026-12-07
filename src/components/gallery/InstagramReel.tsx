"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { InstagramReelItem } from "@/lib/types";
import { ArrowUpRight, Instagram } from "@/components/ui/Icons";
import s from "./Reel.module.css";

declare global {
  interface Window {
    instgrm?: { Embeds: { process: () => void } };
  }
}

const SCRIPT_SRC = "https://www.instagram.com/embed.js";
let scriptPromise: Promise<void> | null = null;

/** Loads Instagram's official embed script once per page. */
function loadInstagramScript() {
  if (typeof window === "undefined") return Promise.reject();
  if (window.instgrm) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const el = document.createElement("script");
      el.src = SCRIPT_SRC;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        scriptPromise = null;
        reject(new Error("Instagram embed script blocked"));
      };
      document.body.appendChild(el);
    });
  }
  return scriptPromise;
}

/** Accepts reel / post / tv permalinks; returns a canonical URL or null. */
export function normalizeInstagramUrl(url: string) {
  const m = url.trim().match(/^https?:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
  if (!m) return null;
  const kind = m[1].toLowerCase() === "reels" ? "reel" : m[1].toLowerCase();
  return `https://www.instagram.com/${kind}/${m[2]}/`;
}

type State = "idle" | "loading" | "ready" | "fallback";

/**
 * Embeds a public Instagram reel using Instagram's official embed.
 * If the embed can't load (blocked, private, removed, offline), shows
 * an elegant card linking to the original on Instagram instead.
 */
export function InstagramReel({ url, title, thumbnail }: InstagramReelItem) {
  const permalink = normalizeInstagramUrl(url);
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>(permalink ? "idle" : "fallback");

  // Wait until the reel is near the viewport before loading anything
  useEffect(() => {
    if (!permalink || !host.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          setState("loading");
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(host.current);
    return () => io.disconnect();
  }, [permalink]);

  useEffect(() => {
    if (state !== "loading" || !permalink || !host.current) return;
    const el = host.current;
    el.innerHTML = "";
    const bq = document.createElement("blockquote");
    bq.className = "instagram-media";
    bq.setAttribute("data-instgrm-permalink", permalink);
    bq.setAttribute("data-instgrm-version", "14");
    bq.setAttribute("data-instgrm-captioned", "");
    el.appendChild(bq);

    let done = false;
    const finish = (next: State) => {
      if (done) return;
      done = true;
      setState(next);
    };

    // Ready once Instagram has swapped the blockquote for a rendered iframe
    const mo = new MutationObserver(() => {
      const frame = el.querySelector("iframe");
      if (frame) frame.addEventListener("load", () => finish("ready"), { once: true });
    });
    mo.observe(el, { childList: true, subtree: true });
    const timeout = window.setTimeout(() => finish("fallback"), 10000);

    loadInstagramScript()
      .then(() => window.instgrm?.Embeds.process())
      .catch(() => finish("fallback"));

    return () => {
      mo.disconnect();
      window.clearTimeout(timeout);
    };
  }, [state, permalink]);

  const original = permalink ?? url;

  if (state === "fallback") {
    return (
      <div className={s.reel}>
        <a href={original} target="_blank" rel="noopener noreferrer" className={s.fallback}>
          {thumbnail && <Image src={thumbnail} alt="" fill sizes="(min-width: 760px) 33vw, 100vw" className={s.thumb} />}
          <Instagram className={s.igMark} />
          <div className={s.fbBody}>
            <p className="eyebrow eyebrow--plain">Instagram Reel</p>
            <p className={s.fbTitle}>{title ?? "Watch on Instagram"}</p>
            <p className={s.fbNote}>This reel can&apos;t be shown here right now.</p>
            <span className="btn btn--primary btn--sm">
              Watch on Instagram <ArrowUpRight />
            </span>
          </div>
        </a>
      </div>
    );
  }

  return (
    <div className={s.reel}>
      <div className={s.embed}>
        <div ref={host} />
        {state !== "ready" && (
          <div className={s.loading} aria-live="polite">
            Loading reel…
          </div>
        )}
      </div>
      <a href={original} target="_blank" rel="noopener noreferrer" className={s.open}>
        {title ?? "Open on Instagram"} <ArrowUpRight />
      </a>
    </div>
  );
}

export function ReelGrid({ reels }: { reels: InstagramReelItem[] }) {
  return (
    <div className={s.grid}>
      {reels.map((r) => (
        <InstagramReel key={r.url} {...r} />
      ))}
    </div>
  );
}
