import Link from "next/link";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { eventPhase } from "@/server/catalog";
import { dateOnly, inr } from "@/lib/money";
import { EVENT_STATUS } from "@/lib/status";
import { Empty, PageHeader, Panel, Pill, ui as s, withParams } from "@/components/admin/ui";
import { IPlus } from "@/components/admin/icons";

export const metadata = { title: "Events" };

type SP = Promise<{ status?: string; q?: string }>;

export default async function EventsAdmin({ searchParams }: { searchParams: SP }) {
  const admin = await requirePage("events.manage");
  const sp = await searchParams;
  const status = ["draft", "published", "archived"].includes(sp.status ?? "") ? sp.status! : null;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const sql = db();
  const rows = await sql<
    {
      id: string;
      title: string;
      slug: string;
      status: string;
      publish_at: Date | null;
      starts_at: Date | null;
      ends_at: Date | null;
      phase_override: "upcoming" | "past" | null;
      booking_mode: string;
      capacity: number;
      sold: number;
      reserved: number;
      revenue: number;
      bookings: number;
    }[]
  >`
    select e.id, e.title, e.slug, e.status, e.publish_at, e.starts_at, e.ends_at, e.phase_override, e.booking_mode,
           coalesce(c.capacity, 0)::int as capacity, coalesce(c.sold, 0)::int as sold, coalesce(c.reserved, 0)::int as reserved,
           coalesce((select sum(p.amount_paise) from payments p join bookings b on b.id = p.booking_id
                      where b.event_id = e.id and p.status = 'verified'), 0)::bigint as revenue,
           (select count(*)::int from bookings b where b.event_id = e.id) as bookings
      from events e
      left join (select event_id, sum(capacity) capacity, sum(sold) sold, sum(reserved) reserved from ticket_categories group by event_id) c
        on c.event_id = e.id
     where (${status}::text is null or e.status = ${status})
       and (${q} = '' or e.title ilike ${"%" + q + "%"} or e.slug ilike ${"%" + q + "%"})
     order by coalesce(e.starts_at, e.created_at) desc`;
  const money = admin.permissions.has("finance.view");
  const cur = { status: sp.status, q: sp.q };

  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Events"
        description="Published events appear on the website immediately. Drafts and archived events are hidden."
        actions={
          <Link href="/admin/events/new" className={`${s.btn} ${s.primary}`}>
            <IPlus /> New event
          </Link>
        }
      />
      <div className={s.filters}>
        <div className={s.seg}>
          {[["", "All"], ["published", "Published"], ["draft", "Drafts"], ["archived", "Archived"]].map(([k, l]) => (
            <Link key={k} href={withParams("/admin/events", cur, { status: k || undefined })} aria-current={(sp.status ?? "") === k ? "true" : undefined}>
              {l}
            </Link>
          ))}
        </div>
        <form className={s.filters} style={{ flex: 1 }} action="/admin/events">
          {status && <input type="hidden" name="status" value={status} />}
          <input className={`${s.input} ${s.search}`} name="q" defaultValue={q} placeholder="Search events" aria-label="Search events" />
          <button className={`${s.btn} ${s.sm}`}>Search</button>
        </form>
      </div>
      <Panel flush>
        {rows.length === 0 ? (
          <Empty
            title={q || status ? "No events match" : "No events yet"}
            body={q || status ? "Try a different filter." : "Create your first event. It stays a draft until you publish it."}
            action={
              <Link href="/admin/events/new" className={`${s.btn} ${s.primary}`}>
                Create event
              </Link>
            }
          />
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table} data-stack="true">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Booking</th>
                  <th className={s.num}>Sold / capacity</th>
                  <th className={s.num}>Bookings</th>
                  {money && <th className={s.num}>Revenue</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => {
                  const scheduled = e.status === "published" && e.publish_at && e.publish_at.getTime() > Date.now();
                  return (
                    <tr key={e.id}>
                      <td data-primary="true">
                        <Link className={s.rowLink} href={`/admin/events/${e.id}`}>
                          {e.title}
                        </Link>
                        <span className={s.sub}>/events/{e.slug}</span>
                      </td>
                      <td data-label="Status">
                        <Pill status={scheduled ? "pending" : e.status} label={scheduled ? `Scheduled ${dateOnly(e.publish_at)}` : EVENT_STATUS[e.status as keyof typeof EVENT_STATUS]} />{" "}
                        <span className={s.tag}>{eventPhase(e)}</span>
                      </td>
                      <td data-label="Date">{e.starts_at ? dateOnly(e.starts_at, { weekday: true }) : <span className={s.faint}>Not set</span>}</td>
                      <td data-label="Booking">
                        <span className={s.tag} data-tone={e.booking_mode === "tickets" ? "accent" : undefined}>
                          {e.booking_mode}
                        </span>
                      </td>
                      <td data-label="Sold / capacity" className={s.num}>
                        {e.capacity ? (
                          <>
                            {e.sold} / {e.capacity}
                            {e.reserved > 0 && <span className={s.sub}>{e.reserved} held</span>}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td data-label="Bookings" className={s.num}>
                        {e.bookings ? <Link href={`/admin/bookings?event=${e.id}`}>{e.bookings}</Link> : 0}
                      </td>
                      {money && (
                        <td data-label="Revenue" className={s.num}>
                          {inr(Number(e.revenue))}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
