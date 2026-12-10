import type { MetadataRoute } from "next";
import { getEvents } from "@/server/catalog";
import { site } from "@/data/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const events = await getEvents();
  const base = site.url.replace(/\/$/, "");
  const pages = ["", "/about", "/events", "/memories", "/contact"].map((p) => ({ url: `${base}${p}` }));
  const eventPages = events.map((e) => ({ url: `${base}/events/${e.slug}` }));
  const galleries = events.filter((e) => e.status === "past").map((e) => ({ url: `${base}/memories/${e.slug}` }));
  return [...pages, ...eventPages, ...galleries];
}
