"use client";

import { useEffect, useRef, useState } from "react";
import type { Resolved, VideoItem } from "@/lib/types";
import { MediaPlaceholder } from "@/components/ui/Media";
import { Expand, Pause, Play, Volume } from "@/components/ui/Icons";
import { cx } from "@/lib/format";
import s from "./Video.module.css";

const fmt = (t: number) => {
  if (!Number.isFinite(t)) return "0:00";
  const m = Math.floor(t / 60);
  const sec = Math.floor(t % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
};

/**
 * A film tile with custom, minimal controls: play/pause, scrubbable
 * progress, mute and full screen. Loads nothing until played.
 */
export function VideoPlayer({ video, tone = "neutral", index }: { video: Resolved<VideoItem>; tone?: "plum" | "warm" | "neutral"; index: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const onTime = () => setTime(v.currentTime);
    const onMeta = () => setDur(v.duration);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
    };
  }, [started]);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (!started) setStarted(true);
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  const n = String(index + 1).padStart(2, "0");

  if (!video.available) {
    return (
      <figure className={s.card}>
        <div className={cx(s.frame, video.orientation === "landscape" && s.landscape, video.orientation === "square" && s.square)}>
          <MediaPlaceholder kind="Video" path={video.src} tone={tone} />
          <span className={s.bigPlay} aria-hidden>
            <Play />
          </span>
        </div>
        <figcaption className={s.cap}>
          <span>Film {n}</span>
          <span>{video.title ?? "Video"}</span>
        </figcaption>
      </figure>
    );
  }

  return (
    <figure className={s.card}>
      <div
        ref={wrap}
        className={cx(s.frame, video.orientation === "landscape" && s.landscape, video.orientation === "square" && s.square, playing && s.isPlaying)}
      >
        <video
          ref={ref}
          className={s.video}
          src={video.src}
          poster={video.poster}
          playsInline
          preload="none"
          muted={muted}
          onClick={toggle}
          aria-label={video.title}
        />
        {!playing && (
          <button type="button" className={s.bigPlay} onClick={toggle} aria-label={`Play ${video.title ?? "video"}`} data-cursor="Play">
            <Play />
          </button>
        )}
        {started && (
          <div className={s.controls}>
            <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause /> : <Play />}
            </button>
            <span className={s.time}>{fmt(time)}</span>
            <input
              type="range"
              className={s.scrub}
              min={0}
              max={dur || 0}
              step={0.1}
              value={time}
              onChange={(e) => {
                const v = ref.current;
                if (v) v.currentTime = Number(e.target.value);
              }}
              aria-label="Seek"
              style={{ ["--p" as string]: `${dur ? (time / dur) * 100 : 0}%` }}
            />
            <span className={s.time}>{fmt(dur)}</span>
            <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Unmute" : "Mute"}>
              <Volume muted={muted} />
            </button>
            <button type="button" onClick={() => wrap.current?.requestFullscreen?.()} aria-label="Full screen">
              <Expand />
            </button>
          </div>
        )}
      </div>
      <figcaption className={s.cap}>
        <span>Film {n}</span>
        <span>{video.title ?? "Video"}</span>
      </figcaption>
    </figure>
  );
}
