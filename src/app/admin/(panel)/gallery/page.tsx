import Link from "next/link";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { dateOnly } from "@/lib/money";
import { Empty, PageHeader, Panel, ui as s } from "@/components/admin/ui";

export const metadata = { title: "Gallery" };

export default async function GalleryIndex() {
  await requirePage("gallery.manage");
  const rows = await db()<{ id: string; title: string; status: string; starts_at: Date | null; published: number; drafts: number }[]>`
    select e.id, e.title, e.status, e.starts_at,
           count(m.id) filter (where m.status = 'published')::int as published,
           count(m.id) filter (where m.status = 'draft')::int as drafts
      from events e left join event_media m on m.event_id = e.id
     where e.status <> 'archived'
     group by e.id order by coalesce(e.starts_at, e.created_at) desc`;
  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Gallery & memories"
        description="Published photos, videos and reels appear on the event's Memories page. Only upload real CLUB SZN event media."
      />
      <Panel flush>
        {rows.length === 0 ? (
          <Empty title="No events yet" body="Create an event first, then add its photos here." />
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table} data-stack="true">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Date</th>
                  <th className={s.num}>Published</th>
                  <th className={s.num}>Drafts</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td data-primary="true">
                      <Link className={s.rowLink} href={`/admin/gallery/${e.id}`}>{e.title}</Link>
                    </td>
                    <td data-label="Date">{dateOnly(e.starts_at)}</td>
                    <td data-label="Published" className={s.num}>{e.published}</td>
                    <td data-label="Drafts" className={s.num}>{e.drafts}</td>
                    <td data-label="">
                      <Link className={`${s.btn} ${s.sm}`} href={`/admin/gallery/${e.id}`}>Manage</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
