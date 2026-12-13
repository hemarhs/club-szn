import Link from "next/link";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { canShowHomepageMemory } from "@/server/catalog";
import { getSetting } from "@/server/settings";
import { saveHomepageMemoriesAction } from "@/app/admin/actions/ops";
import { ActionForm } from "@/components/admin/ActionForm";
import { dateOnly } from "@/lib/money";
import { Empty, Field, PageHeader, Panel, ui as s } from "@/components/admin/ui";

export const metadata = { title: "Gallery" };

export default async function GalleryIndex() {
  await requirePage("gallery.manage");
  const { eventId } = await getSetting("homepage_memories");
  const rows = await db()<{
    id: string; title: string; slug: string; is_public: boolean;
    starts_at: Date | null; ends_at: Date | null; phase_override: "upcoming" | "past" | null;
    published: number; drafts: number;
  }[]>`
    select e.id, e.title, e.slug, e.starts_at, e.ends_at, e.phase_override,
           (e.status = 'published' and (e.publish_at is null or e.publish_at <= now())) as is_public,
           count(m.id) filter (where m.status = 'published')::int as published,
           count(m.id) filter (where m.status = 'draft')::int as drafts
      from events e left join event_media m on m.event_id = e.id
     where e.status <> 'archived'
     group by e.id order by coalesce(e.starts_at, e.created_at) desc`;
  const eligible = rows.filter((e) => e.is_public && canShowHomepageMemory(e));
  const selected = eligible.find((e) => e.id === eventId);
  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Gallery & memories"
        description="Published photos, videos and reels appear on the event's Memories page. Only upload real CLUB SZN event media."
      />
      <div id="homepage-memories" style={{ scrollMarginTop: 80 }}>
        <Panel
          title="Homepage Memories badge"
          meta={selected ? `Now showing · ${selected.title} — Memories` : "Hidden"}
          actions={selected && <Link href={`/memories/${selected.slug}`} className={s.btn} target="_blank">View memories ↗</Link>}
        >
          <ActionForm action={saveHomepageMemoriesAction} submitLabel="Save badge">
            <Field label="Past event" help="Only published past events are available. The featured events carousel is managed separately.">
              <select name="event_id" className={s.input} defaultValue={selected?.id ?? ""} key={selected?.id ?? "hidden"}>
                <option value="">Hide badge</option>
                {eligible.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title} — Memories{e.starts_at ? ` · ${dateOnly(e.starts_at)}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            {eventId && !selected && (
              <p className={s.muted}>The saved event is no longer eligible. Save “Hide badge” to clear it or choose another event.</p>
            )}
          </ActionForm>
        </Panel>
      </div>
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
