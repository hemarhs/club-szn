"use client";
import { useActionState } from "react";
import { saveProfile, memberSignOut } from "./profile-actions";
import f from "@/features/contact/ContactForm.module.css";
import s from "./Account.module.css";
/** Members can update the contact details attached to their bookings. */
export function ProfileForm({ name, phone, email }: { name: string; phone: string; email: string }) {
  const [message, action, pending] = useActionState(saveProfile, "");
  return (
    <section className={s.profile}>
      <p className="muted">{email}</p>
      <form className={f.form} action={action}>
        <label className={f.field}>
          <span className={f.label}>Full name</span>
          <input
            name="name"
            className={f.input}
            defaultValue={name}
            autoComplete="name"
            minLength={2}
            maxLength={80}
            required
          />
        </label>
        <label className={f.field}>
          <span className={f.label}>Phone number</span>
          <input
            name="phone"
            className={f.input}
            defaultValue={phone}
            autoComplete="tel"
            type="tel"
            maxLength={24}
          />
        </label>
        <button className="btn btn--primary" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </button>
        <p role="status">{message}</p>
      </form>
      <form action={memberSignOut}>
        <button className="link-arrow">Sign out</button>
      </form>
    </section>
  );
}
