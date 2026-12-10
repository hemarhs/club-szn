"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, jsonb } from "@/server/db";
import { authorize } from "@/server/auth";
import { audit } from "@/server/audit";
import { requestMeta } from "@/server/request";
import { UserError, pgCode, pgConstraint, run, type ActionResult } from "@/server/errors";
import { checkbox, formObject, httpsUrl, istDateTime, lines, mediaUrl, optText, uuid } from "@/server/validators";

const eventSchema = z
  .object({
    id: z.union([uuid, z.literal("")]).optional(),
    title: z.string().trim().min(2, "Add a title").max(120),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug: lowercase letters, numbers and single hyphens (e.g. new-years-szn)")
      .max(80),
    tagline: optText(160),
    summary: z.string().trim().max(300).default(""),
    description: z.string().trim().max(8000).default(""),
    highlights: lines(12, 120),
    rules: lines(20, 300),
    venue: optText(120),
    address: optText(300),
    city: z.string().trim().min(2).max(60).default("Chennai"),
    map_url: httpsUrl,
    starts_at: istDateTime,
    ends_at: istDateTime,
    time_label: optText(60),
    accent: z.enum(["violet", "gold"]).default("violet"),
    featured: checkbox,
    cover_url: mediaUrl,
    poster_url: mediaUrl,
    cover_alt: optText(160),
    poster_alt: optText(160),
    booking_mode: z.enum(["closed", "coming-soon", "waitlist", "tickets"]),
    booking_opens_at: istDateTime,
    booking_closes_at: istDateTime,
    max_per_booking: z.coerce.number().int().min(1).max(50).default(10),
    booking_note: optText(400),
    external_url: httpsUrl,
    phase_override: z.enum(["", "upcoming", "past"]).transform((v) => (v === "" ? null : v)),
    publish_at: istDateTime,
    instagram_url: httpsUrl,
    extra_fields: lines(6, 80),
  })
  .refine((v) => !v.starts_at || !v.ends_at || v.ends_at >= v.starts_at, { message: "End time must be after the start time", path: ["ends_at"] })
  .refine((v) => !v.booking_opens_at || !v.booking_closes_at || v.booking_closes_at > v.booking_opens_at, {
    message: "Booking must close after it opens",
    path: ["booking_closes_at"],
  });

function refreshPublic(slug?: string) {
  revalidatePath("/", "layout");
  if (slug) revalidatePath(`/events/${slug}`);
}

export async function saveEventAction(fd: FormData): Promise<ActionResult<{ redirect?: string }>> {
  return run(async () => {
    const admin = await authorize("events.manage");
    const v = eventSchema.parse(formObject(fd));
    const extraFields = v.extra_fields.map((l) => {
      const required = l.endsWith("*");
      const label = l.replace(/\*$/, "").trim();
      return { key: label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "field", label, required };
    });
    const links = v.instagram_url ? [{ label: "Instagram", url: v.instagram_url }] : [];
    const row = {
      title: v.title,
      slug: v.slug,
      tagline: v.tagline,
      summary: v.summary,
      description: v.description,
      highlights: v.highlights,
      rules: v.rules,
      venue: v.venue,
      address: v.address,
      city: v.city,
      map_url: v.map_url,
      starts_at: v.starts_at,
      ends_at: v.ends_at,
      time_label: v.time_label,
      accent: v.accent,
      featured: v.featured,
      cover_url: v.cover_url,
      cover_alt: v.cover_alt,
      poster_url: v.poster_url,
      poster_alt: v.poster_alt,
      booking_mode: v.booking_mode,
      booking_opens_at: v.booking_opens_at,
      booking_closes_at: v.booking_closes_at,
      max_per_booking: v.max_per_booking,
      booking_note: v.booking_note,
      external_url: v.external_url,
      phase_override: v.phase_override,
      publish_at: v.publish_at,
    };
    const { ip } = await requestMeta();
    const sql = db();
    try {
      if (v.id) {
        const id = v.id;
        await sql.begin(async (tx) => {
          const [before] = await tx`select * from events where id = ${id} for update`;
          if (!before) throw new UserError("Event not found.", "not-found");
          await tx`
            update events set ${tx(row)}, links = ${jsonb(links)}::jsonb,
              extra_fields = ${jsonb(extraFields)}::jsonb, updated_at = now()
             where id = ${id}`;
          const changed = Object.keys(row).filter((k) => JSON.stringify((before as Record<string, unknown>)[k]) !== JSON.stringify((row as Record<string, unknown>)[k]));
          await audit(tx, admin, {
            action: "event.updated",
            entityType: "event",
            entityId: id,
            summary: `${v.title}${changed.length ? ` · ${changed.join(", ")}` : ""}`,
            before: Object.fromEntries(changed.map((k) => [k, (before as Record<string, unknown>)[k]])),
            after: Object.fromEntries(changed.map((k) => [k, (row as Record<string, unknown>)[k]])),
            ip,
          });
        });
        refreshPublic(v.slug);
        return {};
      }
      const id = await sql.begin(async (tx) => {
        const [e] = await tx<{ id: string }[]>`
          insert into events ${tx({ ...row, status: "draft", created_by: admin.id })} returning id`;
        await tx`update events set links = ${jsonb(links)}::jsonb, extra_fields = ${jsonb(extraFields)}::jsonb where id = ${e.id}`;
        await audit(tx, admin, { action: "event.created", entityType: "event", entityId: e.id, summary: v.title, after: row, ip });
        return e.id;
      });
      return { redirect: `/admin/events/${id}?tab=tickets&created=1` };
    } catch (e) {
      if (pgCode(e) === "23505" && pgConstraint(e) === "events_slug_key") {
        throw new UserError("Another event already uses this slug (web address). Choose a different one.", "validation");
      }
      throw e;
    }
  }, "Event saved.");
}

export async function setEventStatusAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("events.manage");
    const id = uuid.parse(fd.get("id"));
    const status = z.enum(["draft", "published", "archived"]).parse(fd.get("status"));
    const { ip } = await requestMeta();
    const sql = db();
    const slug = await sql.begin(async (tx) => {
      const [e] = await tx<{ status: string; title: string; slug: string; summary: string; booking_mode: string }[]>`
        select status, title, slug, summary, booking_mode from events where id = ${id} for update`;
      if (!e) throw new UserError("Event not found.", "not-found");
      if (status === "published") {
        if (!e.summary.trim()) throw new UserError("Add a short summary before publishing.", "validation");
        if (e.booking_mode === "tickets") {
          const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from ticket_categories where event_id = ${id} and is_active`;
          if (!n) throw new UserError("Booking mode is “Tickets”, so add at least one active ticket category before publishing.", "validation");
        }
      }
      await tx`update events set status = ${status}, updated_at = now(),
                 published_at = case when ${status} = 'published' then coalesce(published_at, now()) else published_at end,
                 archived_at = case when ${status} = 'archived' then now() else null end
               where id = ${id}`;
      await audit(tx, admin, {
        action: status === "published" ? "event.published" : status === "archived" ? "event.archived" : "event.unpublished",
        entityType: "event",
        entityId: id,
        summary: e.title,
        before: { status: e.status },
        after: { status },
        ip,
      });
      return e.slug;
    });
    refreshPublic(slug);
    return null;
  }, status(fd));
}

function status(fd: FormData) {
  const s = fd.get("status");
  return s === "published" ? "Published. It's now live on the website." : s === "archived" ? "Archived." : "Unpublished. It's hidden from the website.";
}

export async function deleteEventAction(fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const admin = await authorize("events.manage");
    const id = uuid.parse(fd.get("id"));
    const { ip } = await requestMeta();
    await db().begin(async (tx) => {
      const [e] = await tx<{ title: string; status: string }[]>`select title, status from events where id = ${id} for update`;
      if (!e) throw new UserError("Event not found.", "not-found");
      const [{ n }] = await tx<{ n: number }[]>`
        select (select count(*) from bookings where event_id = ${id}) + (select count(*) from waitlist_entries where event_id = ${id})::int as n`;
      if (Number(n) > 0 || e.status === "published") {
        throw new UserError("This event has bookings, waitlist entries or is published, so it can't be deleted. Archive it instead.", "has-records");
      }
      await tx`delete from event_media where event_id = ${id}`;
      await tx`delete from ticket_categories where event_id = ${id}`;
      await tx`delete from admin_event_assignments where event_id = ${id}`;
      await tx`delete from events where id = ${id}`;
      await audit(tx, admin, { action: "event.deleted", entityType: "event", entityId: id, summary: e.title, ip });
    });
    refreshPublic();
    return { redirect: "/admin/events" };
  }, "Draft event deleted.");
}

const categorySchema = z.object({
  id: z.union([uuid, z.literal("")]).optional(),
  event_id: uuid,
  name: z.string().trim().min(2, "Name the ticket category").max(60),
  kind: z.enum(["general", "couple", "group", "vip"]),
  description: optText(160),
  price: z.coerce.number({ error: "Enter a price" }).min(0, "Price can't be negative").max(1_000_000),
  admits: z.coerce.number().int().min(1).max(20),
  capacity: z.coerce.number().int().min(0, "Capacity can't be negative").max(100_000),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
  is_active: checkbox,
});

export async function saveCategoryAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("events.manage");
    const v = categorySchema.parse(formObject(fd));
    const pricePaise = Math.round(v.price * 100);
    const { ip } = await requestMeta();
    const sql = db();
    let slug = "";
    try {
      await sql.begin(async (tx) => {
        const [ev] = await tx<{ slug: string }[]>`select slug from events where id = ${v.event_id}`;
        if (!ev) throw new UserError("Event not found.", "not-found");
        slug = ev.slug;
        if (v.id) {
          const [before] = await tx<{ name: string; price_paise: number; capacity: number; reserved: number; sold: number; is_active: boolean }[]>`
            select name, price_paise, capacity, reserved, sold, is_active from ticket_categories where id = ${v.id} and event_id = ${v.event_id} for update`;
          if (!before) throw new UserError("Ticket category not found.", "not-found");
          if (v.capacity < before.reserved + before.sold) {
            throw new UserError(`Capacity can't be lower than ${before.reserved + before.sold} (already sold or held).`, "validation");
          }
          await tx`
            update ticket_categories set name = ${v.name}, kind = ${v.kind}, description = ${v.description}, price_paise = ${pricePaise},
              admits = ${v.admits}, capacity = ${v.capacity}, sort_order = ${v.sort_order}, is_active = ${v.is_active}, updated_at = now()
             where id = ${v.id}`;
          await audit(tx, admin, {
            action: "ticket_category.updated",
            entityType: "ticket_category",
            entityId: v.id,
            summary: `${v.name} · ₹${v.price} · ${v.capacity} seats`,
            before: { name: before.name, price_paise: before.price_paise, capacity: before.capacity, is_active: before.is_active },
            after: { name: v.name, price_paise: pricePaise, capacity: v.capacity, is_active: v.is_active },
            ip,
          });
        } else {
          const [c] = await tx<{ id: string }[]>`
            insert into ticket_categories (event_id, name, kind, description, price_paise, admits, capacity, sort_order, is_active)
            values (${v.event_id}, ${v.name}, ${v.kind}, ${v.description}, ${pricePaise}, ${v.admits}, ${v.capacity}, ${v.sort_order}, ${v.is_active})
            returning id`;
          await audit(tx, admin, { action: "ticket_category.created", entityType: "ticket_category", entityId: c.id, summary: `${v.name} · ₹${v.price} · ${v.capacity} seats`, ip });
        }
      });
    } catch (e) {
      if (pgCode(e) === "23514") throw new UserError("Capacity can't be lower than tickets already sold or held.", "validation");
      throw e;
    }
    refreshPublic(slug);
    return null;
  }, "Ticket category saved.");
}

export async function assignStaffAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("admins.manage");
    const eventId = uuid.parse(fd.get("event_id"));
    const adminIds = fd.getAll("admin_ids").map((x) => uuid.parse(x));
    await db().begin(async (tx) => {
      await tx`delete from admin_event_assignments where event_id = ${eventId}`;
      for (const a of adminIds) await tx`insert into admin_event_assignments (admin_id, event_id) values (${a}, ${eventId}) on conflict do nothing`;
      await audit(tx, admin, { action: "event.staff_assigned", entityType: "event", entityId: eventId, summary: `${adminIds.length} check-in staff`, after: { adminIds } });
    });
    return null;
  }, "Check-in staff updated.");
}
