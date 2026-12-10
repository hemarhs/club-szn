import Link from "next/link";
import { BOOKING_STATUS, PAYMENT_STATUS } from "@/lib/status";
import { ui as s } from "./ui";

/** GET form: every filter is in the URL, so views can be bookmarked and shared, and work without JS. */
export function BookingFilters({
  base,
  sp,
  events,
  showPayment = true,
  statusOptions = "booking",
}: {
  base: string;
  sp: Record<string, string | undefined>;
  events: { id: string; title: string }[];
  showPayment?: boolean;
  statusOptions?: "booking" | "payment";
}) {
  return (
    <form className={s.filters} action={base} method="get">
      <label className={`${s.field} ${s.search}`}>
        <span className={s.label}>Search</span>
        <input className={s.input} name="q" defaultValue={sp.q} placeholder="Booking ID, name, email, phone or UTR" />
      </label>
      <label className={s.field}>
        <span className={s.label}>Event</span>
        <select className={s.input} name="event" defaultValue={sp.event ?? ""}>
          <option value="">All events</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
      </label>
      {statusOptions === "booking" ? (
        <label className={s.field}>
          <span className={s.label}>Booking status</span>
          <select className={s.input} name="status" defaultValue={sp.status ?? ""}>
            <option value="">Any</option>
            <option value="pending">Pending (awaiting payment or verification)</option>
            {Object.entries(BOOKING_STATUS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
            <option value="refund">Has a refund</option>
          </select>
        </label>
      ) : null}
      {showPayment && (
        <label className={s.field}>
          <span className={s.label}>Payment status</span>
          <select className={s.input} name={statusOptions === "payment" ? "status" : "payment"} defaultValue={(statusOptions === "payment" ? sp.status : sp.payment) ?? ""}>
            <option value="">Any</option>
            {statusOptions === "payment" && <option value="review">Needs review (pending + late)</option>}
            {Object.entries(PAYMENT_STATUS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={s.field} style={{ maxWidth: 160 }}>
        <span className={s.label}>From</span>
        <input className={s.input} type="date" name="from" defaultValue={sp.from} />
      </label>
      <label className={s.field} style={{ maxWidth: 160 }}>
        <span className={s.label}>To</span>
        <input className={s.input} type="date" name="to" defaultValue={sp.to} />
      </label>
      <label className={s.field} style={{ maxWidth: 140 }}>
        <span className={s.label}>Sort</span>
        <select className={s.input} name="sort" defaultValue={sp.sort ?? "newest"}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </label>
      <div style={{ display: "flex", gap: 6 }}>
        <button className={`${s.btn} ${s.primary}`} type="submit">
          Apply
        </button>
        <Link className={`${s.btn} ${s.ghost}`} href={base}>
          Reset
        </Link>
      </div>
    </form>
  );
}
