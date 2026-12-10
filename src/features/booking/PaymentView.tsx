"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import s from "./Checkout.module.css";

type Props = {
  code: string;
  token: string;
  mode: "pay" | "expired";
  amountLabel: string;
  amountRupees: string;
  holdExpiresAt: string;
  serverNow: string;
  holdMinutes: number;
  merchantName: string | null;
  upiId: string | null;
  qrUrl: string | null;
  instructions: string | null;
};

function useCountdown(expiresAt: string, serverNow: string) {
  // Offset corrects for a wrong clock on the customer's phone. The deadline itself
  // comes from the server, so refreshing the page never restarts the timer.
  const offset = useMemo(() => new Date(serverNow).getTime() - Date.now(), [serverNow]);
  const end = new Date(expiresAt).getTime();
  const [left, setLeft] = useState(() => Math.max(0, end - (Date.now() + offset)));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, end - (Date.now() + offset))), 500);
    return () => clearInterval(t);
  }, [end, offset]);
  return left;
}

export function PaymentView(p: Props) {
  const router = useRouter();
  const left = useCountdown(p.holdExpiresAt, p.serverNow);
  const expired = p.mode === "expired" || left <= 0;
  const refreshed = useRef(false);

  useEffect(() => {
    if (p.mode === "pay" && left <= 0 && !refreshed.current) {
      refreshed.current = true;
      // Let the server confirm the expiry and release the tickets.
      setTimeout(() => router.refresh(), 800);
    }
  }, [left, p.mode, router]);

  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const total = Math.max(1, p.holdMinutes) * 60000;

  const upiLink =
    p.upiId && p.merchantName
      ? `upi://pay?pa=${encodeURIComponent(p.upiId)}&pn=${encodeURIComponent(p.merchantName)}&am=${p.amountRupees}&cu=INR&tn=${encodeURIComponent(p.code)}`
      : null;

  if (expired) {
    return (
      <>
        <div className={s.state} data-tone="muted" role="status">
          <h2>Your reservation expired.</h2>
          <p>
            The payment window ended, so the tickets we were holding have been released and no ticket was issued. You can start a
            new booking from the event page if tickets are still available.
          </p>
        </div>
        <section className={s.panel} aria-label="Already paid">
          <div className={s.panelHead}>
            <span>Already paid?</span>
          </div>
          <div className={s.panelBody}>
            <p className={s.inlineNote}>
              If money left your account for this booking, submit the UTR below. It will <b>not</b> be confirmed automatically: our
              team will review it and either confirm the booking (if tickets are still available) or refund you.
            </p>
            <UtrForm code={p.code} token={p.token} late />
          </div>
        </section>
      </>
    );
  }

  return (
    <section className={s.panel} aria-label="Pay by UPI">
      <div className={s.panelHead}>
        <span>Pay by UPI</span>
        <span>Step 2 of 2</span>
      </div>
      <div className={s.panelBody}>
        <div>
          <div className={s.timer} data-urgent={left < 60000} role="timer" aria-live="off">
            <span>Tickets held for</span>
            <b>
              {mm}:{ss}
            </b>
          </div>
          <div className={s.timerBar} aria-hidden>
            <span style={{ transform: `scaleX(${Math.min(1, left / total)})` }} />
          </div>
        </div>

        <div className={s.payGrid}>
          <div className={s.qr}>
            {p.qrUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.qrUrl} alt={`Official CLUB SZN UPI QR code for ${p.merchantName ?? "the merchant"}`} />
            ) : null}
          </div>
          <div className={s.stack}>
            <div>
              <p className={s.legend}>Amount to pay</p>
              <p className={s.amount}>{p.amountLabel}</p>
            </div>
            <dl className={s.kv}>
              <div>
                <dt>Merchant</dt>
                <dd>{p.merchantName}</dd>
              </div>
              <div>
                <dt>Booking ID</dt>
                <dd>{p.code}</dd>
              </div>
            </dl>
            {p.upiId && (
              <div className={s.upi}>
                <code>{p.upiId}</code>
                <CopyButton value={p.upiId} />
              </div>
            )}
            {upiLink && (
              <a className={`btn btn--ghost ${s.mobileOnly}`} href={upiLink}>
                Open in a UPI app
              </a>
            )}
          </div>
        </div>

        <ol className={s.steps}>
          <li>Open Google Pay, PhonePe, Paytm, BHIM or any UPI app.</li>
          <li>Scan the official CLUB SZN merchant QR code above (or pay to the UPI ID).</li>
          <li>Check that the merchant name is {p.merchantName ?? "CLUB SZN"} and the amount is exactly {p.amountLabel}.</li>
          <li>Complete the payment in your UPI app.</li>
          <li>Return to this page.</li>
          <li>Enter the UPI transaction reference (UTR / UPI Ref No.) from your app&apos;s payment details.</li>
          <li>Submit it for verification before the timer ends.</li>
        </ol>
        {p.instructions && <p className={s.inlineNote}>{p.instructions}</p>}

        <p className={s.disclaimer}>
          <b>How confirmation works:</b> scanning the QR or paying does not confirm your booking by itself. CLUB SZN&apos;s team checks
          each UTR against our UPI account, then confirms the booking and issues your tickets. Never share your UPI PIN with anyone;
          we will never ask for it.
        </p>

        <UtrForm code={p.code} token={p.token} />
      </div>
    </section>
  );
}

function CopyButton({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.copy}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          /* clipboard blocked: the ID is visible to copy by hand */
        }
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function UtrForm({ code, token, late }: { code: string; token: string; late?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className={s.fields}
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const fd = new FormData(e.currentTarget);
        const file = fd.get("screenshot");
        if (file instanceof File && file.size === 0) fd.delete("screenshot");
        if (file instanceof File && file.size > SEND_LIMIT) {
          // The server accepts about 4 MB per request, so large screenshots are shrunk in the browser first.
          const small = await shrinkImage(file).catch(() => null);
          if (!small || small.size > SEND_LIMIT) {
            setError("The screenshot is too large. Please upload a smaller image (under 4 MB).");
            return;
          }
          fd.set("screenshot", small);
        }
        fd.set("k", token);
        setBusy(true);
        setError(null);
        try {
          const res = await fetch(`/api/booking/${code}/payment`, { method: "POST", body: fd });
          const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
          if (!res.ok || !data.ok) {
            setError(data.error ?? (res.status === 413 ? "The screenshot is too large. Please upload a smaller image." : null) ?? "We couldn't submit your payment details. Please try again.");
            setBusy(false);
            return;
          }
          router.refresh();
        } catch {
          setError("Network problem. Check your connection and try again. Your tickets stay held until the timer ends.");
          setBusy(false);
        }
      }}
    >
      <label className={s.field}>
        <span>UPI transaction reference (UTR)</span>
        <input
          name="utr"
          required
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="e.g. 412345678901"
          maxLength={40}
          pattern="[A-Za-z0-9 ]{6,40}"
        />
      </label>
      <label className={s.field}>
        <span>
          Name on the paying UPI account <i>(optional)</i>
        </span>
        <input name="payerName" maxLength={80} autoComplete="off" />
      </label>
      <label className={s.file}>
        <span>Payment screenshot (optional, JPG/PNG/WebP, max 5 MB, large images are shrunk automatically). Used only as supporting information.</span>
        <input name="screenshot" type="file" accept="image/jpeg,image/png,image/webp" />
      </label>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn--primary" disabled={busy}>
        {busy ? "Submitting…" : late ? "Submit for review" : "Submit payment for verification"}
      </button>
    </form>
  );
}

const SEND_LIMIT = 3.8 * 1024 * 1024;

/** Re-encodes a large image as a JPEG of at most 2000px on its longest side. */
async function shrinkImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not process the image");
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}
