"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { authorize } from "@/server/auth";
import { audit } from "@/server/audit";
import { scanTicket, type ScanResult } from "@/server/checkin";
import { UserError, run, type ActionResult } from "@/server/errors";
import { checkbox, formObject, mediaUrl, optText, uuid } from "@/server/validators";
import { canShowHomepageMemory } from "@/server/catalog";
import { getSetting, putSetting } from "@/server/settings";
import { removeObjects } from "@/server/storage";

/* ---------------- Check-in ---------------- */

export async function scanTicketAction(eventId: string, code: string, manual = false): Promise<ActionResult<ScanResult>> {
  return run(async () => {
    const admin = await authorize("checkin.scan");
    return scanTicket(admin, uuid.parse(eventId), String(code ?? ""), z.boolean().parse(manual));
  });
}

/* ---------------- Waitlist ---------------- */

export async function setWaitlistStatusAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("waitlist.manage");
    const id = uuid.parse(fd.get("id"));
    const status = z.enum(["waiting", "contacted", "converted", "not_interested"]).parse(fd.get("status"));
    await db().begin(async (tx) => {
      const [w] = await tx<{ status: string; email: string }[]>`select status, email from waitlist_entries where id = ${id} for update`;
      if (!w) throw new UserError("Entry not found.", "not-found");
      await tx`update waitlist_entries set status = ${status}, updated_at = now() where id = ${id}`;
      await audit(tx, admin, { action: "waitlist.status_changed", entityType: "waitlist", entityId: id, summary: `${w.email}: ${w.status} → ${status}`, before: { status: w.status }, after: { status } });
    });
    return null;
  }, "Waitlist entry updated.");
}

/* ---------------- Gallery ---------------- */

export async function saveHomepageMemoriesAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("gallery.manage");
    const eventId = z.union([z.literal(""), uuid]).parse(fd.get("event_id")) || null;
    await db().begin(async (tx) => {
      if (eventId) {
        const [event] = await tx<{ starts_at: Date | null; ends_at: Date | null; phase_override: "upcoming" | "past" | null }[]>`
          select starts_at, ends_at, phase_override from events
          where id = ${eventId} and status = 'published' and (publish_at is null or publish_at <= now())
          for share`;
        if (!event || !canShowHomepageMemory(event)) {
          throw new UserError("Choose a published event that has already ended.", "validation");
        }
      }
      const before = await getSetting("homepage_memories", tx);
      const after = { eventId };
      await putSetting(tx, "homepage_memories", after, admin.id);
      await audit(tx, admin, { action: "gallery.homepage_memories_changed", entityType: "settings", entityId: "homepage_memories", before, after });
    });
    revalidatePath("/");
    revalidatePath("/admin/gallery");
    return null;
  }, "Homepage Memories badge saved.");
}

const mediaSchema = z.object({
  event_id: uuid,
  kind: z.enum(["image", "video", "reel"]),
  url: z.string().trim().min(1, "Add a file or link"),
  storage_path: z.string().trim().max(200).optional().default(""),
  caption: optText(200),
  alt: optText(200),
  orientation: z.enum(["", "portrait", "landscape", "square"]).transform((v) => (v === "" ? null : v)),
  publish: checkbox,
});

export async function addMediaAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("gallery.manage");
    const v = mediaSchema.parse(formObject(fd));
    let url: string | null;
    if (v.kind === "reel") {
      const m = v.url.match(/^https:\/\/(www\.)?instagram\.com\/(reel|reels|p)\/[A-Za-z0-9_-]+\/?(\?.*)?$/);
      if (!m) throw new UserError("Paste a public Instagram reel link, e.g. https://www.instagram.com/reel/ABC123/", "validation");
      url = v.url.split("?")[0];
    } else {
      url = mediaUrl.parse(v.url);
    }
    if (!url) throw new UserError("Add a file or link", "validation");
    const sql = db();
    await sql.begin(async (tx) => {
      const [{ next }] = await tx<{ next: number }[]>`select coalesce(max(sort_order), 0)::int + 10 as next from event_media where event_id = ${v.event_id}`;
      const [m] = await tx<{ id: string }[]>`
        insert into event_media (event_id, kind, url, storage_path, caption, alt, orientation, sort_order, status, created_by)
        values (${v.event_id}, ${v.kind}, ${url}, ${v.storage_path || null}, ${v.caption}, ${v.alt}, ${v.orientation}, ${next},
                ${v.publish ? "published" : "draft"}, ${admin.id})
        returning id`;
      await audit(tx, admin, { action: "gallery.added", entityType: "event_media", entityId: m.id, summary: `${v.kind} ${v.publish ? "(published)" : "(draft)"}` });
    });
    revalidatePath("/", "layout");
    return null;
  }, "Added to the gallery.");
}

export async function updateMediaAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("gallery.manage");
    const id = uuid.parse(fd.get("id"));
    const op = z.enum(["publish", "unpublish", "archive", "delete", "up", "down", "caption"]).parse(fd.get("op"));
    const sql = db();
    let removePath: string | null = null;
    await sql.begin(async (tx) => {
      const [m] = await tx<{ id: string; event_id: string; status: string; sort_order: number; storage_path: string | null; kind: string }[]>`
        select id, event_id, status, sort_order, storage_path, kind from event_media where id = ${id} for update`;
      if (!m) throw new UserError("Media not found.", "not-found");
      if (op === "publish" || op === "unpublish" || op === "archive") {
        const status = op === "publish" ? "published" : op === "unpublish" ? "draft" : "archived";
        await tx`update event_media set status = ${status}, updated_at = now() where id = ${id}`;
      } else if (op === "delete") {
        if (m.status === "published") throw new UserError("Unpublish it first, then delete.", "invalid-state");
        await tx`delete from event_media where id = ${id}`;
        removePath = m.storage_path;
      } else if (op === "caption") {
        const caption = optText(200).parse(fd.get("caption"));
        const alt = optText(200).parse(fd.get("alt"));
        await tx`update event_media set caption = ${caption}, alt = ${alt}, updated_at = now() where id = ${id}`;
      } else {
        const [other] = await tx<{ id: string; sort_order: number }[]>`
          select id, sort_order from event_media where event_id = ${m.event_id} and status <> 'archived' and id <> ${id}
            and ${op === "up" ? tx`sort_order <= ${m.sort_order}` : tx`sort_order >= ${m.sort_order}`}
          order by ${op === "up" ? tx`sort_order desc` : tx`sort_order asc`}, created_at limit 1 for update`;
        if (other) {
          const a = other.sort_order === m.sort_order ? m.sort_order + (op === "up" ? -1 : 1) : other.sort_order;
          await tx`update event_media set sort_order = ${a} where id = ${id}`;
          await tx`update event_media set sort_order = ${m.sort_order} where id = ${other.id}`;
        }
      }
      if (op !== "up" && op !== "down") {
        await audit(tx, admin, { action: `gallery.${op}`, entityType: "event_media", entityId: id, summary: m.kind });
      }
    });
    if (removePath) await removeObjects("public", [removePath]).catch((e) => console.error("[gallery] storage delete failed", e));
    revalidatePath("/", "layout");
    return null;
  });
}

/** Publishes every draft photo/video of one event in one go. */
export async function publishAllMediaAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("gallery.manage");
    const eventId = uuid.parse(fd.get("event_id"));
    const sql = db();
    await sql.begin(async (tx) => {
      const rows = await tx<{ id: string }[]>`
        update event_media set status = 'published', updated_at = now()
         where event_id = ${eventId} and status = 'draft' returning id`;
      if (!rows.length) throw new UserError("There are no drafts to publish.", "invalid-state");
      await audit(tx, admin, { action: "gallery.publish_all", entityType: "event", entityId: eventId, summary: `${rows.length} item(s) published` });
    });
    revalidatePath("/", "layout");
    return null;
  }, "All drafts are published.");
}
