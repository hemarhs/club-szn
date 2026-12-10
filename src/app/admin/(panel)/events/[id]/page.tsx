import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { eventPhase } from "@/server/catalog";
import { z } from "zod";
import { dateOnly, dateTime, inr } from "@/lib/money";
import { BOOKING_STATUS, EVENT_STATUS } from "@/lib/status";
import { EventForm, type EventRecord } from "@/components/admin/EventForm";
import { ActionDialog, ActionForm } from "@/components/admin/ActionForm";
import { Empty, Field, Notice, PageHeader, Panel, Pill, Stat, ui as s } from "@/components/admin/ui";
import { IExternal } from "@/components/admin/icons";
import { assignStaffAction, deleteEventAction, saveCategoryAction, setEventStatusAction } from "@/app/admin/actions/events";

export const metadata = { title: "Event" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; created?: string }> };

export default async function EventDetail({ params, searchParams }: Props) {
  const admin = await requirePage("events.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const sql = db();
  const [e] = await sql<(EventRecord & { status: string; published_at: Date | null })[]>`select * from events where id = ${id}`;
  if (!e) notFound();
  const tab = ["details", "tickets", "sales", "staff"].includes(sp.tab ?? "") ? sp.tab! : "details";
  const money = admin.permissions.has("finance.view");

  const cats = await sql<
    { id: string; name: string; kind: string; description: string | null; price_paise: number; admits: number; capacity: number; reserved: number; sold: number; sort_order: number; is_active: boolean }[]
  >`select * from ticket_categories where event_id = ${id} order by sort_order, price_paise`;
  const [sales] = await sql<{ revenue: number; confirmed: number; pending: number; tickets: number; checked_in: number; waitlist: number }[]>`
    select coalesce((select sum(p.amount_paise) from payments p join bookings b on b.id = p.booking_id where b.event_id = ${id} and p.status = 'verified'), 0)::bigint as revenue,
           (select count(*)::int from bookings where event_id = ${id} and status = 'confirmed') as confirmed,
           (select count(*)::int from bookings where event_id = ${id} and status in ('awaiting_payment', 'payment_submitted')) as pending,
           (select count(*)::int from tickets where event_id = ${id} and status <> 'cancelled') as tickets,
           (select count(*)::int from tickets where event_id = ${id} and status = 'checked_in') as checked_in,
           (select count(*)::int from waitlist_entries where event_id = ${id} and status in ('waiting', 'contacted')) as waitlist`;
  const capacity = cats.reduce((a, c) => a + c.capacity, 0);
  const sold = cats.reduce((a, c) => a + c.sold, 0);
  const held = cats.reduce((a, c) => a + c.reserved, 0);
  const scheduled = e.status === "published" && e.publish_at && e.publish_at.getTime() > Date.now();

  const statusButtons = (
    <>
      <a href={`/events/${e.slug}`} target="_blank" rel="noopener" className={s.btn}>
        <IExternal /> {e.status === "published" ? "View live" : "Preview"}
      </a>
      {e.status !== "published" && (
        <ActionDialog
          action={setEventStatusAction}
          trigger="Publish"
          triggerVariant="primary"
          title={`Publish ${e.title}?`}
          description={scheduled || e.publish_at ? "It will appear on the website at the scheduled time." : "It will appear on the website straight away."}
          submitLabel="Publish"
        >
          <input type="hidden" name="id" value={e.id} />
          <input type="hidden" name="status" value="published" />
        </ActionDialog>
      )}
      {e.status === "published" && (
        <ActionDialog action={setEventStatusAction} trigger="Unpublish" title={`Unpublish ${e.title}?`} description="It disappears from the website. Bookings and tickets are kept." submitLabel="Unpublish" variant="danger">
          <input type="hidden" name="id" value={e.id} />
          <input type="hidden" name="status" value="draft" />
        </ActionDialog>
      )}
      {e.status !== "archived" && (
        <ActionDialog action={setEventStatusAction} trigger="Archive" triggerVariant="ghost" title="Archive this event?" description="Hidden from the website and the default lists. All bookings, payments and tickets are kept." submitLabel="Archive" variant="danger">
          <input type="hidden" name="id" value={e.id} />
          <input type="hidden" name="status" value="archived" />
        </ActionDialog>
      )}
    </>
  );

  return (
    <>
      <PageHeader
        eyebrow={`Event · ${eventPhase(e)}`}
        title={e.title}
        description={
          <>
            <Pill status={scheduled ? "pending" : e.status} label={scheduled ? `Scheduled for ${dateTime(e.publish_at)}` : EVENT_STATUS[e.status as keyof typeof EVENT_STATUS]} />{" "}
            <span className={s.faint}>
              {e.starts_at ? dateOnly(e.starts_at, { weekday: true }) : "Date not set"} · /events/{e.slug}
            </span>
          </>
        }
        actions={statusButtons}
      />
      {sp.created && <Notice tone="ok" title="Draft created">Add ticket categories below, then publish when you're ready.</Notice>}
      {e.booking_mode === "tickets" && cats.filter((c) => c.is_active).length === 0 && (
        <Notice tone="warn">Booking mode is “Tickets” but there are no active ticket categories, so customers can’t book.</Notice>
      )}

      <nav className={s.tabs} aria-label="Event sections">
        {[["details", "Details"], ["tickets", `Tickets (${cats.length})`], ["sales", "Sales"], ...(admin.permissions.has("admins.manage") ? [["staff", "Check-in staff"]] : [])].map(([k, l]) => (
          <Link key={k} href={`/admin/events/${e.id}?tab=${k}`} aria-current={tab === k ? "page" : undefined}>
            {l}
          </Link>
        ))}
      </nav>

      {tab === "details" && (
        <>
          <EventForm event={e} />
          {e.status !== "published" && (
            <Panel title="Danger zone">
              <p className={s.muted}>Only drafts with no bookings or waitlist entries can be deleted. Everything else should be archived so records are kept.</p>
              <div>
                <ActionDialog action={deleteEventAction} trigger="Delete draft" triggerVariant="danger" title="Delete this draft permanently?" description="This can't be undone." submitLabel="Delete" variant="danger">
                  <input type="hidden" name="id" value={e.id} />
                </ActionDialog>
              </div>
            </Panel>
          )}
        </>
      )}

      {tab === "tickets" && (
        <>
          <div className={s.stats}>
            <Stat label="Capacity" value={capacity} />
            <Stat label="Sold" value={sold} />
            <Stat label="Held at checkout" value={held} hint="Released automatically when holds expire" />
            <Stat label="Available" value={Math.max(0, capacity - sold - held)} />
          </div>
          <Panel title="Ticket categories" flush>
            {cats.length === 0 ? (
              <Empty title="No ticket categories" body="Add at least one (e.g. General Admission) before switching booking to Tickets." />
            ) : (
              <div className={s.tableWrap}>
                <table className={s.table} data-stack="true">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th className={s.num}>Price</th>
                      <th className={s.num}>Sold</th>
                      <th className={s.num}>Held</th>
                      <th className={s.num}>Left</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {cats.map((c) => (
                      <tr key={c.id}>
                        <td data-primary="true">
                          <b>{c.name}</b>
                          <span className={s.sub}>
                            {c.kind}
                            {c.admits > 1 ? ` · admits ${c.admits}` : ""}
                            {c.description ? ` · ${c.description}` : ""}
                          </span>
                        </td>
                        <td data-label="Price" className={s.num}>{inr(c.price_paise)}</td>
                        <td data-label="Sold" className={s.num}>{c.sold} / {c.capacity}</td>
                        <td data-label="Held" className={s.num}>{c.reserved}</td>
                        <td data-label="Left" className={s.num}>{Math.max(0, c.capacity - c.sold - c.reserved)}</td>
                        <td data-label="Status">
                          <Pill status={c.is_active ? "published" : "archived"} label={c.is_active ? "On sale" : "Hidden"} />
                        </td>
                        <td data-label="">
                          <ActionDialog action={saveCategoryAction} trigger="Edit" small title={`Edit ${c.name}`} description="Price changes apply to new bookings only." submitLabel="Save">
                            <CategoryFields eventId={e.id} c={c} />
                          </ActionDialog>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          <Panel title="Add a ticket category">
            <ActionForm action={saveCategoryAction} submitLabel="Add category" reset>
              <CategoryFields eventId={e.id} />
            </ActionForm>
          </Panel>
        </>
      )}

      {tab === "sales" && <SalesTab id={e.id} money={money} sales={sales} cats={cats} />}
      {tab === "staff" && admin.permissions.has("admins.manage") && <StaffTab eventId={e.id} />}
    </>
  );
}

function CategoryFields({ eventId, c }: { eventId: string; c?: { id: string; name: string; kind: string; description: string | null; price_paise: number; admits: number; capacity: number; sort_order: number; is_active: boolean } }) {
  return (
    <div className={s.formGrid}>
      <input type="hidden" name="event_id" value={eventId} />
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Name">
        <input className={s.input} name="name" defaultValue={c?.name} required maxLength={60} placeholder="General Admission" />
      </Field>
      <Field label="Type">
        <select className={s.input} name="kind" defaultValue={c?.kind ?? "general"}>
          <option value="general">General</option>
          <option value="couple">Couple</option>
          <option value="group">Group</option>
          <option value="vip">VIP</option>
        </select>
      </Field>
      <Field label="Price (₹)">
        <input className={s.input} name="price" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={c ? c.price_paise / 100 : undefined} required />
      </Field>
      <Field label="Capacity (passes)">
        <input className={s.input} name="capacity" type="number" min={0} inputMode="numeric" defaultValue={c?.capacity} required />
      </Field>
      <Field label="People admitted per pass">
        <input className={s.input} name="admits" type="number" min={1} max={20} defaultValue={c?.admits ?? 1} />
      </Field>
      <Field label="Sort order">
        <input className={s.input} name="sort_order" type="number" min={0} max={999} defaultValue={c?.sort_order ?? 0} />
      </Field>
      <Field label="Short description" span2>
        <input className={s.input} name="description" defaultValue={c?.description ?? ""} maxLength={160} placeholder="Entry + one drink" />
      </Field>
      <label className={`${s.check} ${s.span2}`}>
        <input type="checkbox" name="is_active" defaultChecked={c?.is_active ?? true} /> On sale (visible to customers)
      </label>
    </div>
  );
}

async function SalesTab({
  id,
  money,
  sales,
  cats,
}: {
  id: string;
  money: boolean;
  sales: { revenue: number; confirmed: number; pending: number; tickets: number; checked_in: number; waitlist: number };
  cats: { id: string; name: string; price_paise: number; sold: number; capacity: number }[];
}) {
  const recent = await db()<{ id: string; code: string; status: string; quantity: number; amount_paise: number; created_at: Date; name: string; category: string }[]>`
    select b.id, b.code, b.status, b.quantity, b.amount_paise, b.created_at, c.name, t.name as category
      from bookings b join customers c on c.id = b.customer_id join ticket_categories t on t.id = b.ticket_category_id
     where b.event_id = ${id} order by b.created_at desc limit 10`;
  return (
    <>
      <div className={s.stats} data-wide="true">
        {money && <Stat hero label="Verified revenue" value={inr(Number(sales.revenue))} />}
        <Stat label="Confirmed bookings" value={sales.confirmed} href={`/admin/bookings?event=${id}&status=confirmed`} />
        <Stat label="Pending payment" value={sales.pending} href={`/admin/bookings?event=${id}&status=pending`} />
        <Stat label="Tickets issued" value={sales.tickets} />
        <Stat label="Checked in" value={sales.checked_in} href={`/admin/checkin/${id}`} />
        <Stat label="On waitlist" value={sales.waitlist} href={`/admin/waitlist?event=${id}`} />
      </div>
      {money && cats.length > 0 && (
        <Panel title="Revenue by category" meta="Sold passes × current price is an estimate; verified revenue above is exact">
          <dl className={s.dl}>
            {cats.map((c) => (
              <div key={c.id}>
                <dt>{c.name}</dt>
                <dd>
                  {c.sold} of {c.capacity} sold · {inr(c.sold * c.price_paise)} at current price
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
      )}
      <Panel title="Latest bookings" flush actions={<Link className={`${s.btn} ${s.sm}`} href={`/admin/bookings?event=${id}`}>All bookings for this event</Link>}>
        {recent.length ? (
          <ul className={s.feed}>
            {recent.map((b) => (
              <li key={b.id}>
                <span>
                  <Link className={s.rowLink} href={`/admin/bookings/${b.id}`}>{b.code}</Link>{" "}
                  <span className={s.muted}>· {b.name} · {b.quantity}× {b.category}</span>
                </span>
                <time>{dateTime(b.created_at)}</time>
                <span><Pill status={b.status} label={BOOKING_STATUS[b.status as keyof typeof BOOKING_STATUS]} /></span>
                <span className={s.mono}>{inr(b.amount_paise)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No bookings for this event yet" />
        )}
      </Panel>
    </>
  );
}

async function StaffTab({ eventId }: { eventId: string }) {
  const staff = await db()<{ id: string; name: string; email: string; assigned: boolean }[]>`
    select a.id, a.name, a.email, exists(select 1 from admin_event_assignments x where x.admin_id = a.id and x.event_id = ${eventId}) as assigned
      from admin_users a where a.role = 'checkin_staff' and a.status = 'active' order by a.name`;
  return (
    <Panel title="Check-in staff for this event" meta="Event Managers and Super Admins can check in at any event">
      {staff.length === 0 ? (
        <Empty title="No check-in staff accounts" body="Create Check-in Staff accounts in Settings → Admins first." />
      ) : (
        <ActionForm action={assignStaffAction} submitLabel="Save assignments">
          <input type="hidden" name="event_id" value={eventId} />
          {staff.map((a) => (
            <label key={a.id} className={s.check}>
              <input type="checkbox" name="admin_ids" value={a.id} defaultChecked={a.assigned} /> {a.name} <span className={s.faint}>{a.email}</span>
            </label>
          ))}
        </ActionForm>
      )}
    </Panel>
  );
}
