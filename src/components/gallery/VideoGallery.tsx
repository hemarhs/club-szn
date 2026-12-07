import type { Resolved, VideoItem } from "@/lib/types";
import { VideoPlayer } from "./VideoPlayer";
import s from "./Video.module.css";

/** A row of films with custom controls. Files load only when played. */
export function VideoGallery({ videos, tone = "neutral" }: { videos: Resolved<VideoItem>[]; tone?: "plum" | "warm" | "neutral" }) {
  return (
    <ul className={s.grid}>
      {videos.map((v, i) => (
        <li key={`${v.src}-${i}`} className={i % 3 === 1 ? s.offset : undefined}>
          <VideoPlayer video={v} tone={tone} index={i} />
        </li>
      ))}
    </ul>
  );
}
