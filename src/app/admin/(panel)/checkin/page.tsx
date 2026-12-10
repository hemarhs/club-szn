import Link from "next/link";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { dateOnly } from "@/lib/money";
import { Empty, PageHeader, Panel, ui as s } from "@/components/admin/ui";

export const metadata = { title: "Check-in" };

export default async function CheckinIndex() {
  const admin = await requirePage("checkin.scan");
  const all = admin.permissions.has("checkin.all_events");
  const rows = await db()<{ id: string; title: string; starts_at: Date | null; issued: number; checked_in: number }[]>`
    select e.id, e.title, e.starts_at,
           count(t.id) filter (where t.status <> 'cancelled')::int as issued,
           count(t.id) filter (where t.status = 'checked_in')::int as checked_in
      from events e left join tickets t on t.event_id = e.id
     where e.status = 'published'
       and (${all} or e.id = any(${admin.eventIds}::uuid[]))
       and (e.starts_at is null or e.starts_at > now() - interval '3 days')
     group by e.id order by e.starts_at nulls last`;
  return (
    <>
      <PageHeader eyebrow="Door" title="Check-in" description="Choose the event you're working at. Scan each ticket's QR code at the entrance." />
      <Panel flush>
        {rows.length === 0 ? (
          <Empty
            title="No events to check in"
            body={all ? "Published events from the last few days and upcoming events show here." : "You haven't been assigned to an event yet. Ask an Event Manager or Super Admin."}
          />
        ) : (
          <ul className={s.feed}>
            {rows.map((e) => (
              <li key={e.id}>
                <span>
                  <Link className={s.rowLink} href={`/admin/checkin/${e.id}`} style={{ fontSize: 15 }}>
                    {e.title}
                  </Link>
                  <span className={s.sub}>
                    {e.starts_at ? dateOnly(e.starts_at, { weekday: true }) : "Date not set"} · {e.checked_in} of {e.issued} checked in
                  </span>
                </span>
                <Link className={`${s.btn} ${s.primary}`} href={`/admin/checkin/${e.id}`}>
                  Open scanner
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
