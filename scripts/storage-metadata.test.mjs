import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// Exercise the production storage adapter with synthetic responses only.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { shortCircuit: true, url: "data:text/javascript,export {}" };
    if (specifier === "./db") return { shortCircuit: true, url: "data:text/javascript,export class NotConfiguredError extends Error {}" };
    if (specifier === "@/lib/gallery") return next("../lib/gallery.ts", context);
    if (specifier === "./crypto" || specifier === "./production-config") return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const storage = await import("../src/server/storage.ts");
hooks.deregister();

process.env.NODE_ENV = "production";
process.env.SUPABASE_URL = "https://storage.example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only";
process.env.SUPABASE_PUBLIC_BUCKET = "media";
const path = storage.newObjectPath("gallery", "png");

test("signed requests only target the media bucket with overwrite disabled", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).pathname, "/storage/v1/object/upload/sign/media/" + path);
    assert.equal(options.headers["x-upsert"], "false");
    return Response.json({ url: "/upload" });
  });
  const { headers } = await storage.createDirectUpload(path, "image/png");
  assert.equal(headers["x-upsert"], "false");
});

test("storage checks the full object size while reading just its prefix", async (t) => {
  const total = storage.imageLimit("gallery") + 1;
  const response = t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.equal(options.headers.range, "bytes=0-63");
    return new Response(new Uint8Array(64), {
      status: 206, headers: { "content-range": "bytes 0-63/" + total, "content-length": "64" },
    });
  });
  const head = await storage.readObjectHead("public", path);
  assert.equal(head.bytes.length, 64);
  assert.equal(head.size, total);
  response.mock.mockImplementation(async () => new Response(new Uint8Array(64), { status: 206 }));
  await assert.rejects(storage.readObjectHead("public", path), /size unavailable/);
  response.mock.mockImplementation(async () => new Response(new Uint8Array(8), { headers: { "content-length": "8" } }));
  assert.equal((await storage.readObjectHead("public", path)).size, 8);
});

test("development storage is disabled when production credentials are missing", () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal(storage.storageDriver(), null);
});
