export interface ContactMessage {
  topic: "general" | "collaboration";
  name: string;
  email: string;
  subject: string;
  message: string;
}

export type SendResult = { ok: true } | { ok: false; reason: "not-configured" | "error"; message: string };

const ENDPOINT = process.env.NEXT_PUBLIC_CONTACT_ENDPOINT || "";

/** True only once a real endpoint (Formspree, a Next route handler, etc.) is set. */
export const contactConfigured = ENDPOINT.length > 0;

/**
 * Sends a contact message. With no endpoint configured it does NOT pretend
 * to succeed — it returns `not-configured` so the UI can say so.
 */
export async function sendContactMessage(msg: ContactMessage): Promise<SendResult> {
  if (!contactConfigured) {
    return { ok: false, reason: "not-configured", message: "The contact form is not connected to an inbox yet." };
  }
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(msg),
    });
    if (!res.ok) throw new Error(String(res.status));
    return { ok: true };
  } catch {
    return { ok: false, reason: "error", message: "Something went wrong sending your message. Please try again." };
  }
}

export function validateContact(m: ContactMessage) {
  const errors: Partial<Record<keyof ContactMessage, string>> = {};
  if (m.name.trim().length < 2) errors.name = "Please enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m.email.trim())) errors.email = "Please enter a valid email address.";
  if (m.subject.trim().length < 3) errors.subject = "Please add a short subject.";
  if (m.message.trim().length < 10) errors.message = "Your message should be at least 10 characters.";
  if (m.message.length > 3000) errors.message = "Please keep your message under 3,000 characters.";
  return errors;
}
