import test from "node:test";
import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import postgres from "postgres";
import { databaseTls } from "../src/server/database-tls.mjs";

test("the pooler and direct Supabase hosts use the public CA with server identity checks", async () => {
  for (const host of ["aws-0-ap-south-1.pooler.supabase.com:6543", "db.example.supabase.co:5432"]) {
    const url = "postgresql://example@" + host + "/postgres?sslmode=disable";
    // Inspect the installed driver's final options without opening a connection.
    const client = postgres(url, { ssl: databaseTls(url), prepare: false });
    try {
      const { ssl } = client.options;
      assert.equal(ssl.rejectUnauthorized, true);
      assert.equal(ssl.checkServerIdentity, undefined);
      const root = new X509Certificate(ssl.ca);
      assert.ok(root.ca && root.verify(root.publicKey));
      assert.equal(root.fingerprint256, "80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA");
      assert.ok(Date.parse(root.validTo) > Date.now(), "Renew the Supabase root certificate");
    } finally {
      await client.end();
    }
  }
});

test("other remote databases keep normal certificate verification", () => {
  for (const host of ["db.example.org", "localhost.example.org", "db.example.supabase.co.example.org"]) {
    assert.deepEqual(databaseTls("postgres://" + host + "/club"), { rejectUnauthorized: true });
  }
  assert.throws(() => databaseTls("invalid"), /Invalid DATABASE_URL/);
});

test("local development supports loopback PostgreSQL and honors explicit SSL", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    const url = "postgresql://user@" + host + ":5432/test";
    assert.equal(databaseTls(url), false);
    assert.equal(databaseTls(url + "?sslmode=verify-full").rejectUnauthorized, true);
  }
});
