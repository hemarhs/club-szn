import test from "node:test";
import assert from "node:assert/strict";
import { clientIp } from "../src/server/client-ip.ts";

test("address selection follows the configured host", () => {
  const h = new Headers({
    "x-forwarded-for": "192.0.2.1",
    "x-vercel-forwarded-for": "2001:db8::1",
    "x-real-ip": "192.0.2.2",
  });
  assert.equal(clientIp(h, true, false), "2001:db8::1");
  assert.equal(clientIp(h, false, false), "unknown");
  assert.equal(clientIp(h, false, true), "192.0.2.2");
  h.delete("x-vercel-forwarded-for");
  assert.equal(clientIp(h, true, false), "192.0.2.2");
  h.set("x-real-ip", "192.0.2.1, 192.0.2.2");
  assert.equal(clientIp(h, true, false), "unknown");
});
