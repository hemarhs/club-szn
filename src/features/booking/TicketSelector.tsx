"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "@/components/ui/Icons";
import type { BookingConfig } from "./types";
import { startBookingAction } from "./actions";
import { WaitlistForm } from "./WaitlistForm";
import s from "./Checkout.module.css";

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);

function newKey() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Ticket category + quantity + attendee details. The total shown here is a
 * preview only: the server recalculates the amount from the database.
 */
export function TicketSelector({ eventSlug, booking,member,signInRequired }: { eventSlug: string; booking: BookingConfig;member:{name:string;email:string;phone:string}|null;signInRequired:boolean }) {
  const router = useRouter();
  const tiers = booking.tiers ?? [];
  const firstOpen = tiers.find((t) => (t.available ?? 0) > 0);
  const [tierId, setTierId] = useState(firstOpen?.id ?? "");
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const key = useRef<string>("");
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

  if(signInRequired) return <Link className="btn btn--primary" href={"/login?next="+encodeURIComponent("/events/"+eventSlug+"#book")}>Sign in to book <ArrowRight/></Link>;

  function submit(form: HTMLFormElement) {
    setError(null);
    const fd = new FormData(form);
    if (!key.current) key.current = newKey();
    const extra: Record<string, string> = {};
    for (const f of booking.extraFields ?? []) extra[f.key] = String(fd.get(`extra_${f.key}`) ?? "");
    start(async () => {
      const res = await startBookingAction({
        eventSlug,
        categoryId: tierId,
        quantity: qty,
        name: fd.get("name"),
        email: fd.get("email"),
        phone: fd.get("phone"),
        extra,
        idempotencyKey: key.current,
        consent: fd.get("consent") === "on",
      });
      if (res.ok) {
        router.push(res.data.url);
        return;
      }
      key.current = ""; // allow a fresh attempt after an error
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
      noValidate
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
              <span className={s.tierPrice}>{t.priceInr === null ? "TBA" : inr(t.priceInr)}</span>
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
          <input defaultValue={member?.name} name="name" autoComplete="name" required maxLength={80} aria-invalid={Boolean(fields.name)} />
          {fields.name && <em>{fields.name}</em>}
        </label>
        <label className={s.field}>
          <span>Mobile number</span>
          <input defaultValue={member?.phone} name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98xxxxxxxx" required aria-invalid={Boolean(fields.phone)} />
          {fields.phone && <em>{fields.phone}</em>}
        </label>
        <label className={s.field}>
          <span>Email</span>
          <input defaultValue={member?.email} readOnly={Boolean(member?.email)} name="email" type="email" autoComplete="email" required aria-invalid={Boolean(fields.email)} />
          {fields.email && <em>{fields.email}</em>}
        </label>
        {(booking.extraFields ?? []).map((f) => (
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
        <strong>{inr(total)}</strong>
      </div>

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn btn--primary" disabled={pending || !tier}>
        {pending ? "Reserving your tickets…" : "Continue to payment"} <ArrowRight />
      </button>
      <button type="button" className={s.linkBtn} onClick={() => setWaitlist(true)}>
        Can&apos;t find what you want? Join the waitlist
      </button>
    </form>
  );
}
