import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { emailConfigured, TEMPLATE_LABELS, type TemplateKey } from "@/server/notify";
import { dateTime, relative } from "@/lib/money";
import { ActionForm } from "@/components/admin/ActionForm";
import { Empty, Field, Notice, PageHeader, Panel, Pill, ui as s } from "@/components/admin/ui";
import { markAlertsReadAction, saveTemplateAction } from "@/app/admin/actions/settings";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const admin = await requirePage();
  const { tab: t } = await searchParams;
  const canManage = admin.permissions.has("notifications.manage");
  const tab = t === "templates" || t === "log" ? (canManage ? t : "alerts") : "alerts";
  if (tab === "alerts" && !admin.permissions.has("dashboard.view")) redirect("/admin/denied");
  const sql = db();

  return (
    <>
      <PageHeader eyebrow="System" title="Notifications" description="Dashboard alerts for the team, and the messages customers receive." />
      <nav className={s.tabs}>
        <Link href="/admin/notifications?tab=alerts" aria-current={tab === "alerts" ? "page" : undefined}>Team alerts</Link>
        {canManage && <Link href="/admin/notifications?tab=templates" aria-current={tab === "templates" ? "page" : undefined}>Customer templates</Link>}
        {canManage && <Link href="/admin/notifications?tab=log" aria-current={tab === "log" ? "page" : undefined}>Delivery log</Link>}
      </nav>

      {tab === "alerts" && <Alerts />}
      {tab === "templates" && (
        <>
          {!emailConfigured() && (
            <Notice tone="warn" title="Email isn't connected">
              Messages are recorded but not sent until RESEND_API_KEY and EMAIL_FROM are set. The delivery log shows them as “skipped”, never as sent.
            </Notice>
          )}
          <Notice>
            Use placeholders in double braces, e.g. {"{{customerName}}"}, {"{{bookingCode}}"}, {"{{eventTitle}}"}, {"{{amount}}"}, {"{{bookingUrl}}"}, {"{{ticketsUrl}}"}, {"{{utr}}"}, {"{{reason}}"}.
          </Notice>
          {(await sql<{ key: TemplateKey; subject: string; body: string; enabled: boolean; updated_at: Date }[]>`select * from notification_templates order by key`).map((tpl) => (
            <Panel key={tpl.key} title={TEMPLATE_LABELS[tpl.key] ?? tpl.key} meta={`Updated ${dateTime(tpl.updated_at)}`}>
              <ActionForm action={saveTemplateAction} submitLabel="Save template">
                <input type="hidden" name="key" value={tpl.key} />
                <Field label="Subject">
                  <input className={s.input} name="subject" defaultValue={tpl.subject} maxLength={200} required />
                </Field>
                <Field label="Message">
                  <textarea className={s.input} name="body" defaultValue={tpl.body} maxLength={5000} style={{ minHeight: 180, fontFamily: "var(--font-mono)", fontSize: 12.5 }} required />
                </Field>
                <label className={s.check}>
                  <input type="checkbox" name="enabled" defaultChecked={tpl.enabled} /> Send this message
                </label>
              </ActionForm>
            </Panel>
          ))}
        </>
      )}
      {tab === "log" && <Log />}
    </>
  );
}

async function Alerts() {
  const rows = await db()<{ id: string; template_key: string; body: string; booking_id: string | null; read_at: Date | null; created_at: Date }[]>`
    select id, template_key, body, booking_id, read_at, created_at from notifications where channel = 'dashboard' order by created_at desc limit 60`;
  return (
    <Panel
      title="Team alerts"
      flush
      actions={
        rows.some((r) => !r.read_at) ? (
          <ActionForm action={markAlertsReadAction} submitLabel="Mark all read" variant="default" className={s.formActions} />
        ) : undefined
      }
    >
      {rows.length ? (
        <ul className={s.feed}>
          {rows.map((r) => (
            <li key={r.id} style={{ opacity: r.read_at ? 0.6 : 1 }}>
              <span>
                {!r.read_at && <span className={s.navBadge} style={{ display: "inline-grid", marginRight: 8, minWidth: 8, height: 8, padding: 0 }} />}
                {r.body}
                {r.booking_id && (
                  <span className={s.sub}>
                    <Link href={`/admin/bookings/${r.booking_id}`}>Open booking</Link>
                  </span>
                )}
              </span>
              <time>{relative(r.created_at)}</time>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No alerts" body="You'll see new payment submissions and late payments here." />
      )}
    </Panel>
  );
}

async function Log() {
  const rows = await db()<{ id: string; channel: string; template_key: string; recipient: string; status: string; error: string | null; created_at: Date; sent_at: Date | null }[]>`
    select id, channel, template_key, recipient, status, error, created_at, sent_at from notifications
     where channel <> 'dashboard' order by created_at desc limit 100`;
  return (
    <Panel title="Last 100 customer messages" flush>
      {rows.length ? (
        <div className={s.tableWrap}>
          <table className={s.table} data-stack="true">
            <thead>
              <tr><th>Message</th><th>To</th><th>Channel</th><th>Status</th><th>When</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td data-primary="true">{TEMPLATE_LABELS[r.template_key as TemplateKey] ?? r.template_key}</td>
                  <td data-label="To">{r.recipient}</td>
                  <td data-label="Channel">{r.channel}</td>
                  <td data-label="Status">
                    <Pill status={r.status} />
                    {r.error && <span className={s.sub}>{r.error}</span>}
                  </td>
                  <td data-label="When">{dateTime(r.sent_at ?? r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No messages yet" />
      )}
    </Panel>
  );
}
