import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { cronConfigured, databaseConfigured, signingConfigured } from "../src/server/production-config.ts";

test("production requires usable signing, cron and database credentials", () => {
  process.env.NODE_ENV = "production";
  for (const [key, check, prefix] of [
    ["TICKET_SIGNING_SECRET", signingConfigured, ""],
    ["CRON_SECRET", cronConfigured, ""],
    ["DATABASE_URL", databaseConfigured, "postgresql://user:"],
  ]) {
    delete process.env[key];
    assert.equal(check(), false);
    for (const value of ["short", "x".repeat(40), "dev-only-placeholder-0123456789abcdef", randomBytes(32).toString("hex")]) {
      process.env[key] = prefix ? prefix + value + "@example.invalid/test" : value;
      assert.equal(check(), value.length === 64);
    }
  }
  process.env.DATABASE_URL = "invalid";
  assert.equal(databaseConfigured(), false);
});
