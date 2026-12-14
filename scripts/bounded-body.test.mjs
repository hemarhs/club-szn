import assert from "node:assert/strict";
import test from "node:test";
import { boundedBody, BodyTooLarge } from "../src/server/bounded-body.ts";

test("form parsing respects the byte cap with or without a size header", async () => {
  const body = new FormData();
  body.set("label", "sample");
  const payload = new Response(body);
  const data = new Uint8Array(await payload.arrayBuffer());
  for (const length of [null, "1", String(data.length)]) {
    const headers = new Headers(payload.headers);
    if (length) headers.set("content-length", length);
    const make = () => new Request("http://localhost", {
      method: "POST", headers, duplex: "half",
      body: new ReadableStream({ start(controller) {
        controller.enqueue(data.slice(0, 10));
        controller.enqueue(data.slice(10));
        controller.close();
      }}),
    });
    assert.equal((await boundedBody(make(), data.length).formData()).get("label"), "sample");
    await assert.rejects(async () => boundedBody(make(), data.length - 1).formData(), BodyTooLarge);
  }
});
