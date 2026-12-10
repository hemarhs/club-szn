import Link from "next/link";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { dateTime } from "@/lib/money";
import { Empty, PageHeader, Pager, Panel, ui as s } from "@/components/admin/ui";

export const metadata = { title: "Activity log" };

const PAGE = 50;

type Row = {
  id: string;
  actor: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  summary: string | null;
  ip: string | null;
  created_at: Date;
};

function entityHref(type: string | null, id: string | null) {
  if (!type || !id) return null;
  switch (type) {
    case "booking":
      return `/admin/bookings/${id}`;
    case "payment":
      return `/admin/payments/${id}`;
    case "event":
      return `/admin/events/${id}`;
    case "customer":
      return `/admin/customers/${id}`;
    default:
      return null;
  }
}

/** Append-only record of every privileged action. The table rejects UPDATE/DELETE at the database level. */
export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; actor?: string; type?: string; page?: string }>;
}) {
  await requirePage("audit.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim().slice(0, 100) || null;
  const actor = sp.actor?.trim().slice(0, 200) || null;
  const type = sp.type?.trim().slice(0, 40) || null;
  const sql = db();

  const where = sql`
    where (${q}::text is null or action ilike '%' || ${q} || '%' or summary ilike '%' || ${q} || '%' or entity_id = ${q})
      and (${actor}::text is null or actor ilike '%' || ${actor} || '%')
      and (${type}::text is null or entity_type = ${type})`;

  const [rows, [{ total }], types] = await Promise.all([
    sql<Row[]>`select id::text, actor, action, entity_type, entity_id, summary, ip, created_at
                 from audit_logs ${where} order by created_at desc, id desc
                 limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql<{ total: number }[]>`select count(*)::int as total from audit_logs ${where}`,
    sql<{ entity_type: string }[]>`select distinct entity_type from audit_logs where entity_type is not null order by 1`,
  ]);
  const cur = sp as Record<string, string | undefined>;

  return (
    <>
      <PageHeader
        eyebrow="System"
        title="Activity log"
        description="Every payment decision, booking change, event edit, sign-in and settings change. Entries can't be edited or deleted."
      />
      <form className={s.filters} action="/admin/activity">
        <label className={`${s.field} ${s.search}`}>
          <span className={s.label}>Search</span>
          <input className={s.input} name="q" defaultValue={sp.q} placeholder="Action, summary or record id" />
        </label>
        <label className={s.field} style={{ maxWidth: 240 }}>
          <span className={s.label}>Who</span>
          <input className={s.input} name="actor" defaultValue={sp.actor} placeholder="Admin email, customer, system" />
        </label>
        <label className={s.field} style={{ maxWidth: 180 }}>
          <span className={s.label}>Record type</span>
          <select className={s.input} name="type" defaultValue={sp.type ?? ""}>
            <option value="">All</option>
            {types.map((t) => (
              <option key={t.entity_type} value={t.entity_type}>
                {t.entity_type}
              </option>
            ))}
          </select>
        </label>
        <button className={`${s.btn} ${s.primary}`}>Apply</button>
      </form>
      <Panel flush>
        {rows.length === 0 ? (
          <Empty title="No activity found" />
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table} data-stack="true">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Who</th>
                    <th>Action</th>
                    <th>Details</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const href = entityHref(r.entity_type, r.entity_id);
                    return (
                      <tr key={r.id}>
                        <td data-label="When" className={s.mono}>{dateTime(r.created_at)}</td>
                        <td data-label="Who">{r.actor}</td>
                        <td data-primary="true" className={s.mono}>{r.action}</td>
                        <td data-label="Details">
                          {r.summary ?? "—"}
                          {href && (
                            <span className={s.sub}>
                              <Link href={href}>Open {r.entity_type}</Link>
                            </span>
                          )}
                        </td>
                        <td data-label="IP" className={s.muted}>{r.ip ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager base="/admin/activity" params={cur} page={page} pageSize={PAGE} total={total} />
          </>
        )}
      </Panel>
    </>
  );
}
