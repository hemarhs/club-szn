"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import s from "./admin.module.css";

type Result = {
  result: "admitted" | "already_checked_in" | "invalid" | "wrong_event" | "unpaid" | "cancelled";
  message: string;
  ticket?: { code: string; holder: string; category: string; admits: number; event: string; bookingCode: string; checkedInAt: string | null; checkedInBy: string | null };
};
type Scan = (eventId: string, code: string, manual: boolean) => Promise<{ ok: true; data: Result } | { ok: false; error: string }>;

const HEAD: Record<Result["result"], string> = {
  admitted: "Admit",
  already_checked_in: "Already used",
  invalid: "Invalid ticket",
  wrong_event: "Wrong event",
  unpaid: "Not paid",
  cancelled: "Cancelled",
};

declare global {
  interface Window {
    BarcodeDetector?: new (o: { formats: string[] }) => { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
  }
}

/**
 * Door scanner for phones. Uses the camera with the native BarcodeDetector
 * where available and jsQR elsewhere (iOS Safari). Every decision is made on
 * the server; this screen only shows the verdict.
 */
export function Scanner({ eventId, scan }: { eventId: string; scan: Scan }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const busy = useRef(false);
  const inflight = useRef(false);
  const last = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const [camera, setCamera] = useState<"off" | "starting" | "on" | "error">("off");
  const [camError, setCamError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [pending, setPending] = useState(false);

  const submit = useCallback(
    async (code: string, manual = false) => {
      if (inflight.current) return;
      const now = Date.now();
      if (!manual) {
        // Camera: ignore frames for a moment after a result, and the same QR still held in front of the lens.
        if (busy.current) return;
        if (code === last.current.code && now - last.current.at < 4000) return;
      }
      last.current = { code, at: now };
      busy.current = true;
      inflight.current = true;
      setPending(true);
      setError(null);
      try {
        const res = await scan(eventId, code, manual);
        if (res.ok) {
          setResult(res.data);
          navigator.vibrate?.(res.data.result === "admitted" ? 80 : [60, 60, 160]);
          router.refresh();
        } else setError(res.error);
      } catch {
        setError("No connection. Check the network and scan again.");
      } finally {
        inflight.current = false;
        setPending(false);
        setTimeout(() => (busy.current = false), 1200);
      }
    },
    [eventId, router, scan],
  );

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera("off");
  }, []);

  async function start() {
    setCamError(null);
    setCamera("starting");
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      stream.current = st;
      if (video.current) {
        video.current.srcObject = st;
        await video.current.play();
      }
      setCamera("on");
    } catch (e) {
      setCamera("error");
      setCamError(e instanceof Error && e.name === "NotAllowedError" ? "Camera permission was denied. Allow camera access in your browser settings, or type the ticket ID below." : "Couldn't open the camera. Type the ticket ID below instead.");
    }
  }

  useEffect(() => {
    if (camera !== "on") return;
    let raf = 0;
    let stopped = false;
    const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
    canvas.current ??= document.createElement("canvas");
    const tick = async () => {
      if (stopped) return;
      const v = video.current;
      if (v && v.readyState >= 2 && !busy.current) {
        try {
          let value: string | null = null;
          if (detector) {
            const codes = await detector.detect(v);
            value = codes[0]?.rawValue ?? null;
          } else {
            const c = canvas.current!;
            const w = 480;
            const h = Math.round((v.videoHeight / v.videoWidth) * w) || 480;
            c.width = w;
            c.height = h;
            const ctx = c.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(v, 0, 0, w, h);
            const img = ctx.getImageData(0, 0, w, h);
            value = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
          }
          if (value) await submit(value);
        } catch {
          /* keep scanning */
        }
      }
      raf = window.setTimeout(() => requestAnimationFrame(tick), 180) as unknown as number;
    };
    tick();
    return () => {
      stopped = true;
      clearTimeout(raf);
    };
  }, [camera, submit]);

  useEffect(() => stop, [stop]);

  const tone = result ? (result.result === "admitted" ? "ok" : result.result === "already_checked_in" ? "warn" : "bad") : undefined;

  return (
    <div className={s.form}>
      <div className={s.scanner}>
        <video ref={video} playsInline muted aria-label="Camera preview" />
        {camera === "on" && <div className={s.scanFrame} aria-hidden />}
        {camera !== "on" && (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 20, textAlign: "center" }}>
            <div style={{ display: "grid", gap: 10, justifyItems: "center" }}>
              <button type="button" className={`${s.btn} ${s.primary} ${s.lg}`} onClick={start} disabled={camera === "starting"}>
                {camera === "starting" ? "Opening camera…" : "Start camera"}
              </button>
              {camError && <p className={s.fieldError}>{camError}</p>}
            </div>
          </div>
        )}
      </div>
      {camera === "on" && (
        <button type="button" className={`${s.btn} ${s.sm} ${s.ghost}`} onClick={stop}>
          Stop camera
        </button>
      )}

      <div aria-live="assertive" role="status">
        {pending && <div className={s.scanResult}>Checking…</div>}
        {!pending && result && (
          <div className={s.scanResult} data-tone={tone}>
            <strong>{HEAD[result.result]}</strong>
            <span>{result.message}</span>
            {result.ticket && (
              <span className={s.muted}>
                {result.ticket.holder} · {result.ticket.category}
                {result.ticket.admits > 1 ? ` · admits ${result.ticket.admits}` : ""} · {result.ticket.code}
                {result.result === "already_checked_in" && result.ticket.checkedInAt && (
                  <>
                    <br />
                    First checked in{" "}
                    {new Intl.DateTimeFormat("en-IN", { timeStyle: "short", dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(result.ticket.checkedInAt))}
                    {result.ticket.checkedInBy ? ` by ${result.ticket.checkedInBy}` : ""}
                  </>
                )}
              </span>
            )}
          </div>
        )}
        {error && (
          <div className={s.notice} data-tone="bad">
            {error}
          </div>
        )}
      </div>

      <form
        className={s.filters}
        onSubmit={(e) => {
          e.preventDefault();
          if (!manual.trim()) return;
          submit(manual.trim(), true);
          setManual("");
        }}
      >
        <label className={`${s.field} ${s.search}`}>
          <span className={s.label}>Or type the ticket ID</span>
          <input
            className={s.input}
            value={manual}
            onChange={(e) => setManual(e.target.value.toUpperCase())}
            placeholder="TKT-XXXX-XXXX"
            autoCapitalize="characters"
            autoComplete="off"
            style={{ fontFamily: "var(--font-mono)", fontSize: 16 }}
          />
        </label>
        <button className={`${s.btn} ${s.primary}`} disabled={pending}>
          Check
        </button>
      </form>
    </div>
  );
}
