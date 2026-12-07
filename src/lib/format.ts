import type { EventItem } from "./types";

export function formatEventDate(event: Pick<EventItem, "date" | "status">, style: "long" | "short" = "long") {
  if (!event.date) return event.status === "upcoming" ? "Date to be announced" : "Date to be added";
  const d = new Date(`${event.date}T00:00:00+05:30`);
  return new Intl.DateTimeFormat("en-IN", {
    weekday: style === "long" ? "long" : undefined,
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}

export function eventPlace(event: Pick<EventItem, "venue" | "city">) {
  return event.venue ? `${event.venue}, ${event.city}` : event.city;
}

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}
