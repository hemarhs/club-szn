import { isIP } from "node:net";

export function clientIp(headers: Pick<Headers, "get">, vercel: boolean, trustedProxy: boolean) {
  // Vercel overwrites its forwarding headers. Elsewhere only trust an edge
  // configured to replace X-Real-IP and prevent direct access to the app.
  const address = vercel
    ? headers.get("x-vercel-forwarded-for") ?? headers.get("x-real-ip")
    : trustedProxy ? headers.get("x-real-ip") : null;
  const ip = address?.trim();
  return ip && isIP(ip) ? ip : "unknown";
}
