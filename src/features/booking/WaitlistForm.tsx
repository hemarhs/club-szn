"use client";

import { useState, useTransition } from "react";
import { joinWaitlistAction } from "./actions";
import s from "./Checkout.module.css";

export function WaitlistForm({ eventSlug, categoryId }: { eventSlug: string; categoryId?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<number | null>(null);

  if (done !== null) {
    return (
      <div className={s.success} role="status">
        <strong>You&apos;re on the waitlist.</strong>
        <span>
          Position {done}. We&apos;ll contact you if tickets become available. This doesn&apos;t reserve a ticket.
        </span>
      </div>
    );
  }

  return (
    <form
      className={s.fields}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        start(async () => {
          const res = await joinWaitlistAction({
            eventSlug,
            categoryId: categoryId ?? "",
            name: fd.get("name"),
            email: fd.get("email"),
            phone: fd.get("phone"),
            quantity: fd.get("quantity"),
          });
          if (res.ok) setDone(res.data.position);
          else {
            setFields(res.fields ?? {});
            setError(res.error);
          }
        });
      }}
    >
      <label className={s.field}>
        <span>Full name</span>
        <input name="name" autoComplete="name" required aria-invalid={Boolean(fields.name)} />
        {fields.name && <em>{fields.name}</em>}
      </label>
      <label className={s.field}>
        <span>Mobile number</span>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required aria-invalid={Boolean(fields.phone)} />
        {fields.phone && <em>{fields.phone}</em>}
      </label>
      <label className={s.field}>
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required aria-invalid={Boolean(fields.email)} />
        {fields.email && <em>{fields.email}</em>}
      </label>
      <label className={s.field}>
        <span>Tickets wanted</span>
        <input name="quantity" type="number" min={1} max={20} defaultValue={1} inputMode="numeric" />
      </label>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn--ghost" disabled={pending}>
        {pending ? "Adding you…" : "Join waitlist"}
      </button>
    </form>
  );
}
