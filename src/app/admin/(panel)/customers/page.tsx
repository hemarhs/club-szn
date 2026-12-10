import Link from "next/link";
import { requirePage } from "@/server/auth";
import { listCustomers } from "@/server/queries2";
import { PAGE_SIZE } from "@/server/queries";
import { dateOnly, inr } from "@/lib/money";
import { Empty, PageHeader, Pager, Panel, ui as s, withParams } from "@/components/admin/ui";
import { IDownload } from "@/components/admin/icons";

export const metadata = { title: "Customers" };

/** A customer record is created from the first booking and matched on email afterwards. */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; page?: string }> }) {
  const admin = await requirePage("customers.view");
  const sp = await searchParams;
  const { rows, total, page } = await listCustomers(sp);
  const money = admin.permissions.has("finance.view");
  const cur = sp as Record<string, string | undefined>;
  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Customers"
        description="Everyone who has started a booking. Contact details are personal data: use them only for their bookings."
        actions={
          admin.permissions.has("data.export") ? (
            <a className={s.btn} href={withParams("/api/admin/export/customers", cur, { page: undefined })}>
              <IDownload /> Export CSV
            </a>
          ) : undefined
        }
      />
      <form className={s.filters} action="/admin/customers">
        <label className={`${s.field} ${s.search}`}>
          <span className={s.label}>Search</span>
          <input className={s.input} name="q" defaultValue={sp.q} placeholder="Name, email or phone" />
        </label>
        <label className={s.field} style={{ maxWidth: 200 }}>
          <span className={s.label}>Sort</span>
          <select className={s.input} name="sort" defaultValue={sp.sort ?? "recent"}>
            <option value="recent">Most recent booking</option>
            {money && <option value="spend">Highest spend</option>}
            <option value="oldest">First seen</option>
          </select>
        </label>
        <button className={`${s.btn} ${s.primary}`}>Apply</button>
      </form>
      <Panel flush>
        {rows.length === 0 ? (
          <Empty title={sp.q ? "No customers match" : "No customers yet"} body={sp.q ? undefined : "Customers are added automatically when they book."} />
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table} data-stack="true">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Mobile</th>
                    <th className={s.num}>Bookings</th>
                    {money && <th className={s.num}>Verified spend</th>}
                    <th>Last booking</th>
                    <th>Customer since</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <td data-primary="true">
                        <Link className={s.rowLink} href={`/admin/customers/${c.id}`}>{c.name}</Link>
                        <span className={s.sub}>{c.email}</span>
                      </td>
                      <td data-label="Mobile">{c.phone}</td>
                      <td data-label="Bookings" className={s.num}>
                        {c.bookings}
                        {c.confirmed > 0 && <span className={s.sub}>{c.confirmed} confirmed</span>}
                      </td>
                      {money && <td data-label="Spend" className={s.num}>{inr(Number(c.spend))}</td>}
                      <td data-label="Last booking">{dateOnly(c.last_booking_at)}</td>
                      <td data-label="Since">{dateOnly(c.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager base="/admin/customers" params={cur} page={page} pageSize={PAGE_SIZE} total={total} />
          </>
        )}
      </Panel>
    </>
  );
}
