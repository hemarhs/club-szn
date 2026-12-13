import Link from "next/link";
import { saveEventAction } from "@/app/admin/actions/events";
import { toIstInput } from "@/lib/money";
import { ActionForm } from "./ActionForm";
import { ImageUpload } from "./ImageUpload";
import { Field, Panel, ui as s } from "./ui";

export type EventRecord = {
  id: string;
  title: string;
  slug: string;
  tagline: string | null;
  summary: string;
  description: string;
  highlights: string[];
  rules: string[];
  venue: string | null;
  address: string | null;
  city: string;
  map_url: string | null;
  starts_at: Date | null;
  ends_at: Date | null;
  time_label: string | null;
  accent: string;
  featured: boolean;
  cover_url: string | null;
  cover_alt: string | null;
  poster_url: string | null;
  poster_alt: string | null;
  booking_mode: string;
  booking_opens_at: Date | null;
  booking_closes_at: Date | null;
  max_per_booking: number;
  booking_note: string | null;
  external_url: string | null;
  phase_override: string | null;
  publish_at: Date | null;
  links: { label: string; url: string }[];
  extra_fields: { label: string; required?: boolean }[];
};

export function EventForm({ event, defaults }: { event?: EventRecord; defaults?: { maxPerBooking: number; rules: string[] } }) {
  const e = event;
  return (
    <ActionForm action={saveEventAction} submitLabel={e ? "Save changes" : "Create draft"} pendingLabel="Saving…" sticky>
      {e && <input type="hidden" name="id" value={e.id} />}
      <div className={s.colsMain}>
        <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
          <Panel title="Basics">
            <div className={s.formGrid}>
              <Field label="Title" span2>
                <input className={s.input} name="title" defaultValue={e?.title} required maxLength={120} />
              </Field>
              <Field label="Web address (slug)" help="Lowercase, hyphens. Shows as /events/your-slug. Changing it breaks old links.">
                <input className={s.input} name="slug" defaultValue={e?.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} />
              </Field>
              <Field label="Tagline" help="One editorial line under the title.">
                <input className={s.input} name="tagline" defaultValue={e?.tagline ?? ""} maxLength={160} />
              </Field>
              <Field label="Summary" help="One or two lines for cards and search results. Required to publish." span2>
                <textarea className={s.input} name="summary" defaultValue={e?.summary} maxLength={300} style={{ minHeight: 70 }} />
              </Field>
              <Field label="Description" help="Separate paragraphs with a blank line." span2>
                <textarea className={s.input} name="description" defaultValue={e?.description} maxLength={8000} style={{ minHeight: 160 }} />
              </Field>
              <Field label="Highlights" help="One per line, e.g. Live DJ set.">
                <textarea className={s.input} name="highlights" defaultValue={e?.highlights.join("\n")} />
              </Field>
              <Field label="Rules" help="One per line. Shown at checkout; customers agree to them.">
                <textarea className={s.input} name="rules" defaultValue={(e?.rules ?? defaults?.rules ?? []).join("\n")} />
              </Field>
            </div>
          </Panel>

          <Panel title="Date and place" meta="All times are India Standard Time (IST)">
            <div className={s.formGrid}>
              <Field label="Starts">
                <input className={s.input} type="datetime-local" name="starts_at" defaultValue={toIstInput(e?.starts_at)} />
              </Field>
              <Field label="Ends">
                <input className={s.input} type="datetime-local" name="ends_at" defaultValue={toIstInput(e?.ends_at)} />
              </Field>
              <Field label="Time label" help='Optional, e.g. "8 PM onwards". Otherwise the start time is shown.'>
                <input className={s.input} name="time_label" defaultValue={e?.time_label ?? ""} maxLength={60} />
              </Field>
              <Field label="City">
                <input className={s.input} name="city" defaultValue={e?.city ?? "Chennai"} required maxLength={60} />
              </Field>
              <Field label="Venue">
                <input className={s.input} name="venue" defaultValue={e?.venue ?? ""} maxLength={120} />
              </Field>
              <Field label="Map link" help="https:// link to Google Maps.">
                <input className={s.input} name="map_url" defaultValue={e?.map_url ?? ""} maxLength={500} />
              </Field>
              <Field label="Address" span2>
                <input className={s.input} name="address" defaultValue={e?.address ?? ""} maxLength={300} />
              </Field>
            </div>
          </Panel>

          <Panel title="Booking">
            <div className={s.formGrid}>
              <Field label="Booking mode" help="Tickets = sell passes with UPI checkout. Waitlist = collect interest only.">
                <select className={s.input} name="booking_mode" defaultValue={e?.booking_mode ?? "coming-soon"}>
                  <option value="coming-soon">Coming soon (no booking yet)</option>
                  <option value="tickets">Tickets (UPI checkout)</option>
                  <option value="waitlist">Waitlist only</option>
                  <option value="closed">Closed / past event</option>
                </select>
              </Field>
              <Field label="Max tickets per booking">
                <input className={s.input} type="number" name="max_per_booking" min={1} max={50} defaultValue={e?.max_per_booking ?? defaults?.maxPerBooking ?? 10} />
              </Field>
              <Field label="Booking opens" help="Leave empty to open as soon as it's published.">
                <input className={s.input} type="datetime-local" name="booking_opens_at" defaultValue={toIstInput(e?.booking_opens_at)} />
              </Field>
              <Field label="Booking closes" help="Leave empty to close when the event starts.">
                <input className={s.input} type="datetime-local" name="booking_closes_at" defaultValue={toIstInput(e?.booking_closes_at)} />
              </Field>
              <Field label="Extra questions at checkout" help='One per line. End with * to make it required, e.g. "Dietary requirements*".' span2>
                <textarea className={s.input} name="extra_fields" defaultValue={e?.extra_fields.map((f) => f.label + (f.required ? "*" : "")).join("\n")} style={{ minHeight: 70 }} />
              </Field>
              <Field label="Note under the booking panel" span2>
                <input className={s.input} name="booking_note" defaultValue={e?.booking_note ?? ""} maxLength={400} />
              </Field>
              <Field label="External ticketing link" help="Only if tickets are sold on a partner site instead.">
                <input className={s.input} name="external_url" defaultValue={e?.external_url ?? ""} maxLength={500} />
              </Field>
            </div>
          </Panel>
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start", minWidth: 0 }}>
          <Panel title="Artwork">
            <ImageUpload name="poster_url" folder="events" label="Poster (portrait 4:5)" defaultValue={e?.poster_url} />
            <Field label="Poster description (alt text)">
              <input className={s.input} name="poster_alt" defaultValue={e?.poster_alt ?? ""} maxLength={160} />
            </Field>
            <ImageUpload name="cover_url" folder="events" label="Cover (landscape)" defaultValue={e?.cover_url} aspect="16 / 9" />
            <Field label="Cover description (alt text)">
              <input className={s.input} name="cover_alt" defaultValue={e?.cover_alt ?? ""} maxLength={160} />
            </Field>
          </Panel>
          <Panel title="Display">
            <label className={s.check}>
              <input type="checkbox" name="featured" defaultChecked={e?.featured} /> Feature in the homepage carousel
            </label>
            <Link className={s.rowLink} href="/admin/gallery#homepage-memories">Choose the homepage Memories badge →</Link>
            <Field label="Accent">
              <select className={s.input} name="accent" defaultValue={e?.accent ?? "violet"}>
                <option value="violet">Violet (default)</option>
                <option value="gold">Ember gold</option>
              </select>
            </Field>
            <Field label="Listed as" help="Automatic uses the event's end time.">
              <select className={s.input} name="phase_override" defaultValue={e?.phase_override ?? ""}>
                <option value="">Automatic</option>
                <option value="upcoming">Always upcoming</option>
                <option value="past">Past event (memories)</option>
              </select>
            </Field>
            <Field label="Schedule publication" help="Optional. When published, stays hidden until this time.">
              <input className={s.input} type="datetime-local" name="publish_at" defaultValue={toIstInput(e?.publish_at)} />
            </Field>
            <Field label="Instagram link">
              <input className={s.input} name="instagram_url" defaultValue={e?.links.find((l) => l.label === "Instagram")?.url ?? ""} maxLength={500} />
            </Field>
          </Panel>
        </div>
      </div>
    </ActionForm>
  );
}
