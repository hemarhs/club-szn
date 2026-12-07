import type { MetadataRoute } from "next";
import { events } from "@/data/events";
import { site } from "@/data/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = site.url.replace(/\/$/, "");
  const pages = ["", "/about", "/events", "/memories", "/contact"].map((p) => ({ url: `${base}${p}` }));
  const eventPages = events.map((e) => ({ url: `${base}/events/${e.slug}` }));
  const galleries = events.filter((e) => e.status === "past").map((e) => ({ url: `${base}/memories/${e.slug}` }));
  return [...pages, ...eventPages, ...galleries];
}
