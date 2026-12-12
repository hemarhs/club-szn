import type { MetadataRoute } from "next";
import { site } from "@/data/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/booking", "/receipt", "/api", "/login", "/account", "/auth"] },
    sitemap: `${site.url.replace(/\/$/, "")}/sitemap.xml`,
  };
}
