import "server-only";
import { db } from "./db";
import { requireMember } from "./member-auth";
import type { BookingStatus, TicketStatus } from "@/lib/status";

/** The member UUID comes from the verified cookie session for each read. */
export async function memberBookings() {
  const member = await requireMember("/account/bookings");
  return db()<
    {
      id: string;
      code: string;
      title: string;
      category: string;
      quantity: number;
      amount_paise: number;
      status: BookingStatus;
      refund_status: string;
      created_at: Date;
      utr: string | null;
      receipt_id: string | null;
    }[]
  >`
    select b.id,b.code,e.title,tc.name category,b.quantity,b.amount_paise,b.status,b.refund_status,b.created_at,
      (select p.id from payments p where p.booking_id=b.id and p.verified_at is not null
        and p.status in ('verified','refund_pending','refunded')) receipt_id,
      (select p.utr from payments p where p.booking_id=b.id and p.utr is not null order by p.created_at desc limit 1) utr
    from bookings b join customers c on c.id=b.customer_id join events e on e.id=b.event_id
    join ticket_categories tc on tc.id=b.ticket_category_id where c.auth_user_id=${member.auth_user_id}
    order by b.created_at desc,b.id`;
}
export async function memberTickets() {
  const member = await requireMember("/account/tickets");
  return db()<
    {
      code: string;
      holder_name: string;
      admits: number;
      status: TicketStatus;
      title: string;
      category: string;
      starts_at: Date | null;
      ends_at: Date | null;
      phase_override: string | null;
    }[]
  >`
    select t.code,t.holder_name,t.admits,t.status,e.title,tc.name category,e.starts_at,e.ends_at,e.phase_override
    from tickets t join bookings b on b.id=t.booking_id join customers c on c.id=b.customer_id
    join events e on e.id=t.event_id join ticket_categories tc on tc.id=t.ticket_category_id
    where c.auth_user_id=${member.auth_user_id} and b.status='confirmed' and b.refund_status='none' and t.status in ('valid','checked_in')
    order by e.starts_at asc nulls last,b.created_at desc,t.seq`;
}
