// Test-server preload. Intercept SMTP at the transport boundary before any network connection.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import SMTPTransport from "nodemailer/lib/smtp-transport";
const dir = process.env.E2E_MAIL_DIR;
const local = ["localhost", "127.0.0.1", "[::1]"];
if (!dir || !local.includes(new URL(process.env.DATABASE_URL).hostname) ||
    process.env.GMAIL_USER !== "club.test@gmail.com" || process.env.GMAIL_APP_PASSWORD !== "e2e-test-only-01") {
  throw new Error("The test mailbox requires local Postgres, E2E_MAIL_DIR and the dummy Gmail settings in e2e.mjs.");
}

function capture(mail, callback) {
  const { host, port, secure, auth } = this.options;
  const { from, to } = mail.message.getEnvelope();
  if (host !== "smtp.gmail.com" || port !== 465 || !secure || from !== auth.user) {
    return callback(new Error("Unexpected SMTP configuration or sender"));
  }
  const { subject, text, html, attachments = [] } = mail.data;
  const message = {
    from, to, subject, text, html,
    attachments: attachments.map(({ cid, content }) => ({ cid, content: content.toString("base64") })),
  };
  const messageId = mail.message.messageId();
  fs.writeFileSync(path.join(dir, crypto.randomUUID() + ".json"), JSON.stringify(message), { mode: 0o600 });
  callback(null, { messageId, accepted: to, rejected: [] });
}

// Next can resolve either the ESM or CommonJS export.
SMTPTransport.prototype.send = capture;
createRequire(import.meta.url)("nodemailer/lib/smtp-transport").prototype.send = capture;
