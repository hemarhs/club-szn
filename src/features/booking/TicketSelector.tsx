"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { inr } from "@/lib/money";
import { ArrowRight } from "@/components/ui/Icons";
import { isInstagramField, type BookingConfig } from "./types";
import { requestCheckoutCodeAction, startBookingAction } from "./actions";
import { WaitlistForm } from "./WaitlistForm";
import s from "./Checkout.module.css";

/**
 * Ticket category + quantity + attendee details. The total shown here is a
 * preview only: the server recalculates the amount from the database.
 */
export function TicketSelector({ eventSlug, booking }: { eventSlug: string; booking: BookingConfig }) {
  const router = useRouter();
  const tiers = booking.tiers ?? [];
  const firstOpen = tiers.find((t) => (t.available ?? 0) > 0);
  const [tierId, setTierId] = useState(firstOpen?.id ?? "");
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [reserving, start] = useTransition();
  const [sending, send] = useTransition();
  const pending = sending || reserving;
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState("");
  const [otp, setOtp] = useState("");
  const [waitlist, setWaitlist] = useState(false);

  const tier = tiers.find((t) => t.id === tierId);
  const max = Math.max(1, Math.min(booking.maxPerBooking ?? 10, tier?.available ?? 1));
  const total = useMemo(() => (tier?.priceInr ?? 0) * qty, [tier, qty]);
  const allSoldOut = tiers.length > 0 && tiers.every((t) => (t.available ?? 0) <= 0);

  const opensAt = booking.opensAt ? new Date(booking.opensAt) : null;
  const closesAt = booking.closesAt ? new Date(booking.closesAt) : null;
  const now = Date.now();
  if (opensAt && opensAt.getTime() > now) {
    return (
      <p className={s.inlineNote}>
        Booking opens{" "}
        {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(opensAt)} IST.
      </p>
    );
  }
  if (closesAt && closesAt.getTime() <= now) {
    return <p className={s.inlineNote}>Booking for this event has closed.</p>;
  }
  if (tiers.length === 0) return <p className={s.inlineNote}>Ticket categories will be announced soon.</p>;

  if (allSoldOut || waitlist) {
    return (
      <div className={s.stack}>
        <p className={s.soldOut}>{allSoldOut ? "Sold out" : "Join the waitlist"}</p>
        <p className={s.inlineNote}>
          Leave your details and we&apos;ll contact you if tickets are released. Joining the waitlist doesn&apos;t reserve a ticket.
        </p>
        <WaitlistForm eventSlug={eventSlug} categoryId={allSoldOut ? undefined : tierId} />
        {!allSoldOut && (
          <button type="button" className={s.linkBtn} onClick={() => setWaitlist(false)}>
            Back to tickets
          </button>
        )}
      </div>
    );
  }

  function sendCode() {
    setError(null);
    send(async () => {
      const result = await requestCheckoutCodeAction({ email, eventSlug });
      if (result.ok) {
        setChallenge(result.data.challenge);
        setOtp("");
        setFields({});
      } else {
        setError(result.error);
        setFields(result.fields ?? {});
      }
    });
  }

  function submit(form: HTMLFormElement) {
    setError(null);
    const fd = new FormData(form);
    const extra: Record<string, string> = {};
    for (const f of booking.extraFields ?? []) {
      if (!isInstagramField(f)) extra[f.key] = String(fd.get(`extra_${f.key}`) ?? "");
    }
    start(async () => {
      const res = await startBookingAction({
        eventSlug,
        categoryId: tierId,
        quantity: qty,
        name: fd.get("name"),
        email: fd.get("email"),
        phone: fd.get("phone"),
        extra,
        instagram: fd.get("instagram"),
        otp,
        challenge,
        consent: fd.get("consent") === "on",
      });
      if (res.ok) {
        router.push(res.data.url);
        return;
      }
      setFields(res.fields ?? {});
      setError(res.error);
      if (res.code === "sold-out") router.refresh();
    });
  }

  return (
    <form
      className={s.stack}
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <fieldset className={s.tiers}>
        <legend className={s.legend}>1 · Ticket</legend>
        {tiers.map((t) => {
          const out = (t.available ?? 0) <= 0;
          return (
            <label key={t.id} className={s.tier} data-active={t.id === tierId} data-out={out}>
              <input
                type="radio"
                name="tier"
                value={t.id}
                checked={t.id === tierId}
                disabled={out}
                onChange={() => {
                  setTierId(t.id);
                  setQty(1);
                }}
              />
              <span className={s.tierName}>
                {t.name}
                <small>
                  {t.description ? `${t.description} · ` : ""}
                  {t.admits && t.admits > 1 ? `Admits ${t.admits} · ` : ""}
                  {out ? "Sold out" : (t.available ?? 0) <= 10 ? `${t.available} left` : "Available"}
                </small>
              </span>
              <span className={s.tierPrice}>{t.priceInr === null ? "TBA" : inr(Math.round(t.priceInr * 100))}</span>
            </label>
          );
        })}
      </fieldset>

      <div className={s.qtyRow}>
        <span className={s.legend}>2 · Quantity</span>
        <div className={s.stepper} role="group" aria-label="Number of tickets">
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="One less">
            −
          </button>
          <output aria-live="polite">{qty}</output>
          <button type="button" onClick={() => setQty((q) => Math.min(max, q + 1))} disabled={qty >= max} aria-label="One more">
            +
          </button>
        </div>
      </div>

      <div className={s.fields}>
        <span className={s.legend}>3 · Your details</span>
        <label className={s.field}>
          <span>Full name</span>
          <input name="name" autoComplete="name" required maxLength={80} aria-invalid={Boolean(fields.name)} />
          {fields.name && <em>{fields.name}</em>}
        </label>
        <label className={s.field}>
          <span>Mobile number</span>
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98xxxxxxxx" required aria-invalid={Boolean(fields.phone)} />
          {fields.phone && <em>{fields.phone}</em>}
        </label>
        <label className={s.field}>
          <span>Email</span>
          <input
            name="email" type="email" autoComplete="email" required
            value={email} disabled={pending} aria-invalid={Boolean(fields.email)}
            onChange={e => {
              setEmail(e.target.value);
              setChallenge("");
              setOtp("");
              setError(null);
              setFields({});
            }}
          />
          {fields.email && <em>{fields.email}</em>}
        </label>
        <label className={s.field}>
          <span>Instagram username</span>
          <input name="instagram" placeholder="@username" required maxLength={31} autoCapitalize="none"
            spellCheck={false} aria-invalid={Boolean(fields.instagram)} />
          {fields.instagram && <em>{fields.instagram}</em>}
        </label>
        <p className={s.inlineNote}>Verify your email to continue. We’ll send your tickets here after payment approval.</p>
        <button type="button" className="btn btn--ghost" onClick={sendCode} disabled={pending || !email.trim()}>
          {sending ? "Sending code…" : challenge ? "Resend email code" : "Send email code"}
        </button>
        {challenge && (
          <label className={s.field}>
            <span>Email verification code</span>
            <small role="status">We sent a six-digit code to {email}. It expires in 10 minutes.</small>
            <input name="otp" value={otp} onChange={e => setOtp(e.target.value)} required
              autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} />
          </label>
        )}
        {(booking.extraFields ?? []).filter(f => !isInstagramField(f)).map((f) => (
          <label key={f.key} className={s.field}>
            <span>
              {f.label}
              {!f.required && <i> (optional)</i>}
            </span>
            <input name={`extra_${f.key}`} required={f.required} maxLength={300} />
          </label>
        ))}
      </div>

      <label className={s.consent}>
        <input type="checkbox" name="consent" required />
        <span>
          I understand my tickets are held for a few minutes while I pay by UPI, and the booking is confirmed only after CLUB SZN verifies the payment.
          {booking.rules && booking.rules.length > 0 && " I agree to the event rules."}
        </span>
      </label>
      {fields.consent && <p className={s.error}>{fields.consent}</p>}

      <div className={s.totalRow}>
        <span>
          {qty} × {tier?.name ?? "ticket"}
        </span>
        <strong>{inr(Math.round(total * 100))}</strong>
      </div>

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn btn--primary" disabled={pending || !tier || !challenge || otp.length !== 6}>
        {reserving ? "Checking your code…" : "Continue to payment"} <ArrowRight />
      </button>
      <button type="button" className={s.linkBtn} onClick={() => setWaitlist(true)}>
        Can&apos;t find what you want? Join the waitlist
      </button>
    </form>
  );
}
