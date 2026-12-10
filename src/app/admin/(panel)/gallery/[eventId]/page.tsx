import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { eventPhase } from "@/server/catalog";
import { ActionDialog, ActionForm } from "@/components/admin/ActionForm";
import { MediaUploader } from "@/components/admin/MediaUploader";
import { Empty, Field, Notice, PageHeader, Panel, Pill, ui as s } from "@/components/admin/ui";
import { IExternal } from "@/components/admin/icons";
import { addMediaAction, publishAllMediaAction, updateMediaAction } from "@/app/admin/actions/ops";

export const metadata = { title: "Gallery" };

export default async function GalleryEvent({ params }: { params: Promise<{ eventId: string }> }) {
  await requirePage("gallery.manage");
  const { eventId } = await params;
  if (!z.uuid().safeParse(eventId).success) notFound();
  const sql = db();
  const [e] = await sql<{ id: string; title: string; slug: string; status: string; phase_override: string | null; starts_at: Date | null; ends_at: Date | null }[]>`
    select id, title, slug, status, phase_override, starts_at, ends_at from events where id = ${eventId}`;
  if (!e) notFound();
  const media = await sql<{ id: string; kind: string; url: string; caption: string | null; alt: string | null; status: string; sort_order: number }[]>`
    select id, kind, url, caption, alt, status, sort_order from event_media where event_id = ${eventId} and status <> 'archived'
     order by sort_order, created_at`;
  const archived = await sql<{ n: number }[]>`select count(*)::int as n from event_media where event_id = ${eventId} and status = 'archived'`;
  const phase = eventPhase(e);

  const op = (id: string, value: string, label: string, variant?: string) => (
    <ActionForm action={updateMediaAction} submitLabel={label} variant={(variant as "danger") ?? "default"} className={s.inlineActions}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={value} />
    </ActionForm>
  );

  return (
    <>
      <PageHeader
        eyebrow="Gallery"
        title={e.title}
        description={`${media.filter((m) => m.status === "published").length} published · ${media.filter((m) => m.status === "draft").length} drafts${archived[0].n ? ` · ${archived[0].n} archived` : ""}`}
        actions={
          <a className={s.btn} href={phase === "past" ? `/memories/${e.slug}` : `/events/${e.slug}`} target="_blank" rel="noopener">
            <IExternal /> Preview public gallery
          </a>
        }
      />
      {(e.status !== "published" || phase !== "past") && (
        <Notice tone="warn">
          The public Memories page shows {phase !== "past" ? "past events only. This event is listed as upcoming, so its published photos show on the event page preview but not under Memories yet" : "published events only. Publish the event to show its gallery"}.
        </Notice>
      )}
      <div className={s.cols2}>
        <Panel title="Upload photos and videos">
          <MediaUploader eventId={e.id} addMedia={addMediaAction} />
        </Panel>
        <Panel title="Add an Instagram reel or existing file">
          <ActionForm action={addMediaAction} submitLabel="Add" reset>
            <input type="hidden" name="event_id" value={e.id} />
            <input type="hidden" name="orientation" value="" />
            <Field label="Type">
              <select className={s.input} name="kind" defaultValue="reel">
                <option value="reel">Instagram reel link</option>
                <option value="image">Photo already on the site (/assets/… path)</option>
                <option value="video">Video already on the site (/assets/… path)</option>
              </select>
            </Field>
            <Field label="Link or path">
              <input className={s.input} name="url" required placeholder="https://www.instagram.com/reel/…" />
            </Field>
            <Field label="Caption (optional)">
              <input className={s.input} name="caption" maxLength={200} />
            </Field>
            <label className={s.check}>
              <input type="checkbox" name="publish" /> Publish now
            </label>
          </ActionForm>
        </Panel>
      </div>
      <Panel title="Media" meta="Order here = order on the website">
        {media.some((m) => m.status === "draft") && (
          <ActionForm action={publishAllMediaAction} submitLabel={`Publish all ${media.filter((m) => m.status === "draft").length} drafts`} variant="success" className={s.inlineActions}>
            <input type="hidden" name="event_id" value={e.id} />
          </ActionForm>
        )}
        {media.length === 0 ? (
          <Empty title="No media yet" body="Upload the real photos and videos from this event." />
        ) : (
          <div className={s.mediaGrid}>
            {media.map((m, i) => (
              <figure key={m.id} className={s.mediaItem} style={{ margin: 0 }}>
                <div className={s.mediaThumb}>
                  {m.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.url} alt={m.alt ?? ""} loading="lazy" />
                  ) : m.kind === "video" ? (
                    <video src={m.url} muted preload="metadata" />
                  ) : (
                    <a href={m.url} target="_blank" rel="noopener noreferrer" className={s.muted}>
                      Instagram reel ↗
                    </a>
                  )}
                  <span className={s.tag}>{i + 1} · {m.kind}</span>
                </div>
                <Pill status={m.status} label={m.status === "published" ? "Published" : "Draft"} />
                {m.caption && <figcaption className={s.sub}>{m.caption}</figcaption>}
                <div className={s.inlineActions}>
                  {m.status === "published" ? op(m.id, "unpublish", "Unpublish") : op(m.id, "publish", "Publish", "success")}
                  {i > 0 && op(m.id, "up", "←")}
                  {i < media.length - 1 && op(m.id, "down", "→")}
                  <ActionDialog action={updateMediaAction} trigger="Edit" small title="Caption and description" submitLabel="Save">
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="op" value="caption" />
                    <Field label="Caption">
                      <input className={s.input} name="caption" defaultValue={m.caption ?? ""} maxLength={200} />
                    </Field>
                    <Field label="Description for screen readers (alt text)">
                      <input className={s.input} name="alt" defaultValue={m.alt ?? ""} maxLength={200} />
                    </Field>
                  </ActionDialog>
                  {m.status !== "published" && (
                    <ActionDialog action={updateMediaAction} trigger="Delete" small triggerVariant="danger" variant="danger" title="Delete this item?" description="The file is removed from storage. This can't be undone." submitLabel="Delete">
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="op" value="delete" />
                    </ActionDialog>
                  )}
                  {op(m.id, "archive", "Archive")}
                </div>
              </figure>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}
