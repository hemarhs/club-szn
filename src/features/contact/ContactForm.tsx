"use client";

import { useState } from "react";
import { site } from "@/data/site";
import { ArrowRight, Instagram } from "@/components/ui/Icons";
import { cx } from "@/lib/format";
import { contactConfigured, sendContactMessage, validateContact, type ContactMessage } from "./service";
import s from "./ContactForm.module.css";

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent" }
  | { kind: "not-configured" }
  | { kind: "error"; message: string };

const empty: ContactMessage = { topic: "general", name: "", email: "", subject: "", message: "" };

export function ContactForm({ defaultTopic = "general" }: { defaultTopic?: ContactMessage["topic"] }) {
  const [values, setValues] = useState<ContactMessage>({ ...empty, topic: defaultTopic });
  const [errors, setErrors] = useState<Partial<Record<keyof ContactMessage, string>>>({});
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [copied, setCopied] = useState(false);

  const set = <K extends keyof ContactMessage>(k: K, v: ContactMessage[K]) => {
    const next = { ...values, [k]: v };
    setValues(next);
    if (touched) setErrors(validateContact(next));
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTouched(true);
    const errs = validateContact(values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0];
      (e.currentTarget.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }
    setStatus({ kind: "sending" });
    const res = await sendContactMessage(values);
    if (res.ok) setStatus({ kind: "sent" });
    else if (res.reason === "not-configured") setStatus({ kind: "not-configured" });
    else setStatus({ kind: "error", message: res.message });
  };

  const copyMessage = async () => {
    const text = `${values.subject}\n\n${values.message}\n\n${values.name} (${values.email})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (status.kind === "sent") {
    return (
      <div className={s.result} role="status">
        <p className={s.resultTitle}>Message sent.</p>
        <p>Thanks, {values.name.split(" ")[0]}. We&apos;ll get back to you at {values.email}.</p>
      </div>
    );
  }

  if (status.kind === "not-configured") {
    return (
      <div className={s.result} role="status">
        <p className={s.resultTitle}>Your message was not sent.</p>
        <p>
          This form isn&apos;t connected to an inbox yet, so nothing was delivered. The quickest way to reach CLUB SZN right
          now is a DM on Instagram. You can copy your message and paste it there.
        </p>
        <div className={s.resultActions}>
          <button type="button" className="btn btn--primary btn--sm" onClick={copyMessage}>
            {copied ? "Copied" : "Copy my message"}
          </button>
          <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--sm">
            <Instagram /> Open Instagram
          </a>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setStatus({ kind: "idle" })}>
            Edit message
          </button>
        </div>
      </div>
    );
  }

  const field = (k: "name" | "email" | "subject", label: string, type = "text", autoComplete?: string, placeholder?: string) => (
    <div className={s.field}>
      <label className={s.label} htmlFor={`c-${k}`}>
        {label}
      </label>
      <input
        id={`c-${k}`}
        name={k}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={cx(s.input, errors[k] && s.invalid)}
        value={values[k]}
        onChange={(e) => set(k, e.target.value)}
        aria-invalid={Boolean(errors[k])}
        aria-describedby={errors[k] ? `c-${k}-err` : undefined}
        required
      />
      {errors[k] && (
        <span id={`c-${k}-err`} className={s.error}>
          {errors[k]}
        </span>
      )}
    </div>
  );

  return (
    <form className={s.form} onSubmit={onSubmit} noValidate>
      {!contactConfigured && (
        <p className={s.notice}>
          <span className={s.dot} aria-hidden />
          <span>
            <b>Heads up:</b> this form is a preview and isn&apos;t connected to an inbox yet. Messages can&apos;t be delivered
            from here for now. Please DM {site.social.instagram.handle} on Instagram.
          </span>
        </p>
      )}

      <fieldset className={s.topics}>
        <legend className={s.label}>What&apos;s it about?</legend>
        {(
          [
            ["general", "General enquiry"],
            ["collaboration", "Event collaboration"],
          ] as const
        ).map(([v, l]) => (
          <label key={v} className={s.topic}>
            <input type="radio" name="topic" value={v} checked={values.topic === v} onChange={() => set("topic", v)} />
            <span>{l}</span>
          </label>
        ))}
      </fieldset>

      <div className={s.row}>
        {field("name", "Name", "text", "name", "Your name")}
        {field("email", "Email", "email", "email", "you@example.com")}
      </div>
      {field("subject", "Subject", "text", "off", values.topic === "collaboration" ? "Brand, venue or artist collab" : "How can we help?")}

      <div className={s.field}>
        <label className={s.label} htmlFor="c-message">
          Message
        </label>
        <textarea
          id="c-message"
          name="message"
          rows={6}
          className={cx(s.input, errors.message && s.invalid)}
          placeholder="Tell us a little more…"
          value={values.message}
          onChange={(e) => set("message", e.target.value)}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "c-message-err" : undefined}
          required
        />
        {errors.message && (
          <span id="c-message-err" className={s.error}>
            {errors.message}
          </span>
        )}
      </div>

      {status.kind === "error" && (
        <p className={s.error} role="alert">
          {status.message}
        </p>
      )}

      <div className={s.footer}>
        <button type="submit" className="btn btn--primary" disabled={status.kind === "sending"}>
          {status.kind === "sending" ? "Sending…" : "Send message"} <ArrowRight />
        </button>
      </div>
    </form>
  );
}
