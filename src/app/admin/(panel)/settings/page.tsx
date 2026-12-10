import Link from "next/link";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { getSetting, paymentReady } from "@/server/settings";
import { publicUrl, storageDriver } from "@/server/storage";
import { emailConfigured } from "@/server/notify";
import { dateTime } from "@/lib/money";
import { GRANTABLE, PERMISSIONS, ROLE_LABEL, ROLE_PERMISSIONS, ROLES } from "@/lib/permissions";
import { ActionDialog, ActionForm } from "@/components/admin/ActionForm";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { Field, Notice, PageHeader, Panel, Pill, ui as s } from "@/components/admin/ui";
import {
  adminResetLinkAction,
  createAdminAction,
  saveBrandSettingsAction,
  saveEventDefaultsAction,
  savePaymentSettingsAction,
  saveSystemSettingsAction,
  updateAdminAction,
} from "@/app/admin/actions/settings";

export const metadata = { title: "Settings" };

const TABS = [
  ["payment", "Payments"],
  ["brand", "Brand"],
  ["events", "Event defaults"],
  ["admins", "Admins & roles"],
  ["system", "System"],
] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const admin = await requirePage("settings.manage");
  const { tab: t } = await searchParams;
  const tab = TABS.some(([k]) => k === t) ? t! : "payment";
  return (
    <>
      <PageHeader eyebrow="System" title="Settings" description="Only Super Admins can change these. Every change is recorded in the activity log." />
      <nav className={s.tabs} aria-label="Settings sections">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/admin/settings?tab=${k}`} aria-current={tab === k ? "page" : undefined}>
            {l}
          </Link>
        ))}
      </nav>
      {tab === "payment" && <PaymentTab />}
      {tab === "brand" && <BrandTab />}
      {tab === "events" && <EventsTab />}
      {tab === "admins" && <AdminsTab selfId={admin.id} />}
      {tab === "system" && <SystemTab />}
    </>
  );
}

async function PaymentTab() {
  const p = await getSetting("payment");
  const ready = paymentReady(p);
  return (
    <div className={s.colsMain}>
      <Panel title="UPI merchant details" meta="Shown to customers on the payment page">
        {!ready && (
          <Notice tone="warn" title="Customers can't book yet">
            Enter CLUB SZN’s official merchant name, UPI ID and upload the merchant QR code from your bank/UPI provider, then switch on “Accept payments”.
          </Notice>
        )}
        <ActionForm action={savePaymentSettingsAction} submitLabel="Save payment settings">
          <div className={s.formGrid}>
            <Field label="Merchant display name" help="Must match the name customers see in their UPI app after scanning.">
              <input className={s.input} name="merchantName" defaultValue={p.merchantName ?? ""} maxLength={80} />
            </Field>
            <Field label="Merchant UPI ID" help="e.g. clubszn@okaxis. Never a personal ID unless that's the official account.">
              <input className={s.input} name="upiId" defaultValue={p.upiId ?? ""} maxLength={100} autoComplete="off" />
            </Field>
            <div className={s.span2}>
              <ImageUpload name="qrUrl" pathName="qrImagePath" folder="merchant" label="Official merchant QR code" defaultValue={p.qrImagePath ? publicUrl(p.qrImagePath) : null} aspect="1 / 1" allowPath={false} help="Upload the QR image exactly as issued. Customers scan this to pay." />
            </div>
            <Field label="Payment window (minutes)" help="How long tickets are held while the customer pays. Default 5.">
              <input className={s.input} type="number" name="holdMinutes" min={2} max={60} defaultValue={p.holdMinutes} />
            </Field>
            <Field label="Payment support phone">
              <input className={s.input} name="supportPhone" defaultValue={p.supportPhone ?? ""} inputMode="tel" />
            </Field>
            <Field label="Payment support email">
              <input className={s.input} name="supportEmail" defaultValue={p.supportEmail ?? ""} type="email" />
            </Field>
            <Field label="Extra instructions (optional)" span2>
              <textarea className={s.input} name="instructions" defaultValue={p.instructions ?? ""} maxLength={600} />
            </Field>
            <label className={`${s.check} ${s.span2}`}>
              <input type="checkbox" name="acceptingPayments" defaultChecked={p.acceptingPayments} /> Accept payments (turns on online booking for events in “Tickets” mode)
            </label>
          </div>
        </ActionForm>
      </Panel>
      <Panel title="How verification works">
        <p className={s.muted}>
          A static UPI QR doesn’t tell the website when money arrives. Customers enter their UTR after paying, and your team matches it against the merchant account under
          Payments. Only verified payments confirm bookings, issue tickets and count as revenue.
        </p>
        <p className={s.muted}>
          The booking module is built so an approved payment gateway can later confirm payments automatically (payments.provider / provider_ref) without changing bookings or tickets.
        </p>
      </Panel>
    </div>
  );
}

async function BrandTab() {
  const b = await getSetting("brand");
  return (
    <Panel title="Brand">
      <ActionForm action={saveBrandSettingsAction} submitLabel="Save brand settings">
        <div className={s.formGrid}>
          <Field label="Brand name">
            <input className={s.input} name="name" defaultValue={b.name} required maxLength={60} />
          </Field>
          <Field label="Contact email" help="Used in admin emails. The public site's contact details still come from src/data/site.ts.">
            <input className={s.input} name="contactEmail" type="email" defaultValue={b.contactEmail ?? ""} />
          </Field>
          <Field label="Support phone">
            <input className={s.input} name="supportPhone" defaultValue={b.supportPhone ?? ""} />
          </Field>
          <Field label="Instagram">
            <input className={s.input} name="instagram" defaultValue={b.instagram ?? ""} placeholder="https://www.instagram.com/club_szn/" />
          </Field>
          <div className={s.span2}>
            <ImageUpload name="logoPath" folder="brand" label="Logo" defaultValue={b.logoPath} aspect="1 / 1" />
          </div>
        </div>
      </ActionForm>
    </Panel>
  );
}

async function EventsTab() {
  const d = await getSetting("event_defaults");
  return (
    <Panel title="Defaults for new events">
      <ActionForm action={saveEventDefaultsAction} submitLabel="Save defaults">
        <div className={s.formGrid}>
          <Field label="Max tickets per booking">
            <input className={s.input} type="number" name="maxPerBooking" min={1} max={50} defaultValue={d.maxPerBooking} />
          </Field>
          <Field label="Close booking this many hours before start" help="Reference for new events; set each event's closing time on the event.">
            <input className={s.input} type="number" name="bookingCloseHoursBefore" min={0} max={168} defaultValue={d.bookingCloseHoursBefore} />
          </Field>
          <Field label="Default event rules" help="One per line. Pre-filled on new events." span2>
            <textarea className={s.input} name="rules" defaultValue={d.rules.join("\n")} />
          </Field>
        </div>
      </ActionForm>
    </Panel>
  );
}

async function AdminsTab({ selfId }: { selfId: string }) {
  const admins = await db()<{ id: string; name: string; email: string; role: (typeof ROLES)[number]; status: string; extra_permissions: string[]; last_login_at: Date | null }[]>`
    select id, name, email, role, status, extra_permissions, last_login_at from admin_users order by status, role, name`;
  return (
    <>
      <Panel title="Team" flush>
        <div className={s.tableWrap}>
          <table className={s.table} data-stack="true">
            <thead>
              <tr>
                <th>Admin</th>
                <th>Role</th>
                <th>Extra access</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td data-primary="true">
                    <b>{a.name}</b> {a.id === selfId && <span className={s.tag}>you</span>}
                    <span className={s.sub}>{a.email}</span>
                  </td>
                  <td data-label="Role">{ROLE_LABEL[a.role]}</td>
                  <td data-label="Extra">{a.extra_permissions.length ? a.extra_permissions.join(", ") : <span className={s.faint}>—</span>}</td>
                  <td data-label="Status"><Pill status={a.status === "active" ? "published" : "archived"} label={a.status === "active" ? "Active" : "Disabled"} /></td>
                  <td data-label="Last sign-in">{dateTime(a.last_login_at)}</td>
                  <td data-label="" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <ActionDialog action={updateAdminAction} trigger="Edit" small title={`Edit ${a.name}`} submitLabel="Save">
                      <input type="hidden" name="id" value={a.id} />
                      <Field label="Role">
                        <select className={s.input} name="role" defaultValue={a.role}>
                          {ROLES.map((r) => (
                            <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Access">
                        <select className={s.input} name="status" defaultValue={a.status}>
                          <option value="active">Active</option>
                          <option value="disabled">Disabled (signs them out everywhere)</option>
                        </select>
                      </Field>
                      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 6 }}>
                        <legend className={s.label} style={{ marginBottom: 6 }}>Extra permissions (not for Super Admins)</legend>
                        {GRANTABLE.map((p) => (
                          <label key={p} className={s.check}>
                            <input type="checkbox" name="extra" value={p} defaultChecked={a.extra_permissions.includes(p)} /> {PERMISSIONS[p]}
                          </label>
                        ))}
                      </fieldset>
                    </ActionDialog>
                    {a.status === "active" && (
                      <ActionDialog action={adminResetLinkAction} trigger="Reset link" small title={`Create a password reset link for ${a.name}?`} description="The link works once, for one hour. Send it to them privately." submitLabel="Create link">
                        <input type="hidden" name="id" value={a.id} />
                      </ActionDialog>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className={s.cols2}>
        <Panel title="Add an admin">
          <ActionForm action={createAdminAction} submitLabel="Create admin" reset>
            <Field label="Name">
              <input className={s.input} name="name" required maxLength={80} />
            </Field>
            <Field label="Email">
              <input className={s.input} name="email" type="email" required autoComplete="off" />
            </Field>
            <Field label="Role">
              <select className={s.input} name="role" defaultValue="checkin_staff">
                {ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                ))}
              </select>
            </Field>
            <Field label="Temporary password" help="At least 10 characters with a number. Ask them to change it after signing in.">
              <input className={s.input} name="password" type="text" required minLength={10} autoComplete="new-password" />
            </Field>
          </ActionForm>
        </Panel>
        <Panel title="What each role can do">
          {ROLES.map((r) => (
            <div key={r}>
              <b>{ROLE_LABEL[r]}</b>
              <p className={s.muted} style={{ fontSize: 13 }}>
                {ROLE_PERMISSIONS[r].map((p) => PERMISSIONS[p]).join(" · ")}
              </p>
            </div>
          ))}
          <p className={s.help}>Check-in Staff only see the events they’re assigned to (Event → Check-in staff). Permissions are enforced on the server.</p>
        </Panel>
      </div>
    </>
  );
}

async function SystemTab() {
  const sys = await getSetting("system");
  const driver = storageDriver();
  const rows: [string, boolean, string][] = [
    ["Database", true, "Connected (DATABASE_URL)"],
    ["File storage", driver === "supabase", driver === "supabase" ? "Supabase Storage" : driver === "local" ? "Local disk (development only — set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for production)" : "Not configured"],
    ["Email (Resend)", emailConfigured(), emailConfigured() ? "Configured" : "Not configured — set RESEND_API_KEY and EMAIL_FROM. Emails are recorded as skipped."],
    ["WhatsApp", false, "Not connected. Needs a Meta WhatsApp Business account with approved message templates."],
    ["Ticket signing secret", Boolean(process.env.TICKET_SIGNING_SECRET && process.env.TICKET_SIGNING_SECRET.length >= 32), process.env.TICKET_SIGNING_SECRET ? "Set" : "Missing — required in production"],
    ["Expiry job", Boolean(process.env.CRON_SECRET), process.env.CRON_SECRET ? "CRON_SECRET set (Vercel Cron calls /api/cron/expire)" : "Set CRON_SECRET. Holds still expire on every page view, the job just makes it punctual."],
  ];
  return (
    <div className={s.cols2}>
      <Panel title="Integrations">
        <dl className={s.dl}>
          {rows.map(([k, ok, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                <Pill status={ok ? "verified" : "pending"} label={ok ? "Ready" : "Action needed"} /> <span className={s.sub}>{v}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel title="Notifications & locale">
        <ActionForm action={saveSystemSettingsAction} submitLabel="Save">
          <label className={s.check}>
            <input type="checkbox" name="emailEnabled" defaultChecked={sys.emailEnabled} /> Send customer emails (when the email provider is configured)
          </label>
          <label className={s.check}>
            <input type="checkbox" name="whatsappEnabled" defaultChecked={sys.whatsappEnabled} /> Queue WhatsApp messages (recorded as skipped until a provider is connected)
          </label>
          <dl className={s.dl}>
            <div><dt>Time zone</dt><dd>Asia/Kolkata (IST) — fixed</dd></div>
            <div><dt>Currency</dt><dd>INR (₹) — fixed</dd></div>
            <div><dt>Exports</dt><dd>CSV (opens in Excel and Google Sheets). Needs the “Export” permission; every export is logged.</dd></div>
          </dl>
        </ActionForm>
      </Panel>
    </div>
  );
}
