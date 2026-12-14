import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { registerHooks } from "node:module";

// Node test runner only. Next normally resolves this marker on the server.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { shortCircuit: true, url: "data:text/javascript,export {}" };
    if (specifier === "./production-config") return next("./production-config.ts", context);
    return next(specifier, context);
  },
});
const signing = await import("../src/server/crypto.ts");
hooks.deregister();

const secret = crypto.randomBytes(32).toString("hex");
process.env.TICKET_SIGNING_SECRET = secret;
const oldMac = (value) => crypto.createHmac("sha256", secret).update(value).digest("base64url");

test("each purpose gets a distinct key", () => {
  const purposes = ["booking", "ticket", "receipt", "checkout-otp", "local-upload"];
  const keys = purposes.map((purpose) => signing.signingKey(purpose).toString("hex"));
  assert.equal(new Set(keys).size, purposes.length);
});

test("copy and resend preserve the exact booking URL for both generations", () => {
  const id = crypto.randomUUID();
  const prior = oldMac("booking:" + id).slice(0, 32);
  const current = signing.bookingToken(id);
  assert.ok(prior !== current);
  for (const token of [prior, current]) {
    assert.ok(signing.existingBookingToken(id, signing.sha256(token)) === token);
  }
  assert.throws(() => signing.existingBookingToken(id, signing.sha256("unrelated")));
});

test("existing and new ticket and receipt QRs validate only for their original records", () => {
  const id = crypto.randomUUID();
  const code = "TKT-ABCD-2345";
  const oldTicket = "SZN1." + code + "." + oldMac(code).slice(0, 22);
  const oldReceipt = oldMac("receipt:" + id);
  assert.ok(oldTicket !== signing.signTicket(code));
  assert.ok(oldReceipt !== signing.receiptSignature(id));
  for (const qr of [oldTicket, signing.signTicket(code)]) {
    assert.ok(signing.parseTicketPayload(qr)?.validSignature);
    assert.ok(!signing.parseTicketPayload(qr.replace("2345", "2346"))?.validSignature);
  }
  for (const receipt of [oldReceipt, signing.receiptSignature(id)]) {
    assert.ok(signing.validReceiptSignature(id, receipt));
    assert.ok(!signing.validReceiptSignature(crypto.randomUUID(), receipt));
  }
});
