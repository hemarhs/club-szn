"use client";

import { useEffect, useRef } from "react";

/**
 * Generative stage lighting: slow volumetric beams in haze, drifting
 * dust and a floor glow. Abstract atmosphere, never a photograph.
 * Rendered at reduced resolution (the upscale softens it like real haze),
 * paused off-screen, and drawn once, still, for reduced motion.
 */
type Accent = "violet" | "ember";

const PALETTES: Record<Accent, { beams: string[]; haze: string[]; dust: string }> = {
  violet: {
    beams: ["169,139,255", "138,92,246", "214,200,255", "120,80,230"],
    haze: ["58,31,122", "90,50,170", "26,15,51"],
    dust: "228,219,251",
  },
  ember: {
    beams: ["233,179,108", "255,210,150", "200,120,60", "169,139,255"],
    haze: ["110,55,18", "70,35,90", "40,20,10"],
    dust: "255,226,180",
  },
};

interface Props {
  accent?: Accent;
  beams?: number;
  /** 0–1 overall brightness */
  intensity?: number;
  className?: string;
  /** Beams follow the pointer slightly */
  interactive?: boolean;
}

export function LightField({ accent = "violet", beams = 6, intensity = 1, className, interactive = true }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pal = PALETTES[accent];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SCALE = 0.5;

    let w = 0,
      h = 0,
      raf = 0,
      visible = true,
      t0 = performance.now();
    let mx = 0.5,
      tmx = 0.5;

    // Deterministic layout so every visit looks composed, not random
    const B = Array.from({ length: beams }, (_, i) => {
      const f = (i + 0.5) / beams;
      return {
        x: 0.08 + f * 0.84,
        base: (f - 0.5) * 0.9 + (i % 2 ? 0.12 : -0.12),
        amp: 0.1 + ((i * 7) % 5) * 0.025,
        speed: 0.05 + ((i * 3) % 4) * 0.018,
        phase: i * 1.7,
        spread: 0.09 + ((i * 5) % 3) * 0.035,
        color: pal.beams[i % pal.beams.length],
        alpha: 0.2 + ((i * 11) % 4) * 0.05,
      };
    });
    const D = Array.from({ length: 70 }, (_, i) => ({
      x: ((i * 61) % 100) / 100,
      y: ((i * 37) % 100) / 100,
      r: 0.6 + ((i * 13) % 5) * 0.45,
      s: 0.004 + ((i * 7) % 5) * 0.0025,
      p: i * 0.9,
    }));

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width * SCALE));
      h = Math.max(1, Math.round(r.height * SCALE));
      canvas.width = w;
      canvas.height = h;
    };

    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      mx += (tmx - mx) * 0.03;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      // Haze banks
      pal.haze.forEach((c, i) => {
        const cx = w * (0.25 + i * 0.28 + Math.sin(t * 0.05 + i) * 0.06);
        const cy = h * (0.55 + Math.cos(t * 0.04 + i * 2) * 0.08);
        const r = Math.max(w, h) * (0.55 + i * 0.1);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, `rgba(${c},${0.32 * intensity})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });

      // Beams from the rig above
      const len = h * 1.5;
      for (const b of B) {
        const ang = b.base + Math.sin(t * b.speed * 2 + b.phase) * b.amp + (mx - 0.5) * 0.18;
        const ox = w * b.x;
        const oy = -h * 0.04;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(ang);
        const g = ctx.createLinearGradient(0, 0, 0, len);
        const a = b.alpha * intensity * (0.75 + 0.25 * Math.sin(t * 0.6 + b.phase));
        g.addColorStop(0, `rgba(${b.color},${a})`);
        g.addColorStop(0.45, `rgba(${b.color},${a * 0.35})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        const half = Math.tan(b.spread) * len;
        ctx.beginPath();
        ctx.moveTo(-2, 0);
        ctx.lineTo(2, 0);
        ctx.lineTo(half, len);
        ctx.lineTo(-half, len);
        ctx.closePath();
        ctx.fill();
        // softer outer cone
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(4, 0);
        ctx.lineTo(half * 1.9, len);
        ctx.lineTo(-half * 1.9, len);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.restore();

        // lamp flare
        const f = ctx.createRadialGradient(ox, 0, 0, ox, 0, h * 0.12);
        f.addColorStop(0, `rgba(${b.color},${0.55 * intensity})`);
        f.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = f;
        ctx.fillRect(ox - h * 0.12, -h * 0.12, h * 0.24, h * 0.24);
      }

      // Floor glow
      const fg = ctx.createRadialGradient(w * 0.5, h * 1.08, 0, w * 0.5, h * 1.08, w * 0.6);
      fg.addColorStop(0, `rgba(${pal.beams[0]},${0.28 * intensity})`);
      fg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, h);

      // Dust caught in the light
      for (const d of D) {
        const y = (d.y - t * d.s + 10) % 1;
        const x = d.x + Math.sin(t * 0.3 + d.p) * 0.01;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + d.p));
        ctx.fillStyle = `rgba(${pal.dust},${0.5 * tw * intensity})`;
        ctx.beginPath();
        ctx.arc(x * w, y * h, d.r * SCALE * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = (now: number) => {
      if (visible) draw(now);
      raf = requestAnimationFrame(loop);
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reduce) draw(t0 + 4000);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: "100px" });
    io.observe(canvas);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") tmx = e.clientX / window.innerWidth;
    };
    if (interactive) window.addEventListener("pointermove", onMove, { passive: true });

    if (reduce) draw(t0 + 4000);
    else raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, [accent, beams, intensity, interactive]);

  return <canvas ref={ref} className={className} aria-hidden style={{ width: "100%", height: "100%", display: "block" }} />;
}
