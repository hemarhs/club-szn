import Link from "next/link";
import QRCode from "qrcode";
import { memberTickets } from "@/server/member-records";
import { signTicket } from "@/server/crypto";
import { eventPhase } from "@/server/catalog";
import { dateOnly } from "@/lib/money";
import { EmptyState } from "@/components/gallery/EmptyState";
import { MemberTicket } from "@/features/member/MemberTicket";
import s from "@/features/member/Account.module.css";

/** Signed passes use the same QR payload the existing door scanners accept. */
export default async function Tickets() {
  const tickets = await memberTickets();
  if (!tickets.length)
    return (
      <EmptyState
        title="No tickets yet."
        body="Your tickets appear here once your booking is confirmed."
        showInstagram={false}
        action={
          <Link className="btn btn--ghost btn--sm" href="/events">
            See upcoming events
          </Link>
        }
      />
    );
  return (
    <>
      {await Promise.all(
        (["upcoming", "past"] as const).map(async (phase) => {
          const rows = tickets.filter((t) => eventPhase(t) === phase);
          if (!rows.length) return null;
          return (
            <section key={phase} className={phase === "past" ? s.past : undefined}>
              <h2 className="caps caps-s">{phase === "past" ? "Past SZNs" : "Upcoming tickets"}</h2>
              <div className={s.grid}>
                {await Promise.all(
                  rows.map(async (t) => (
                    <MemberTicket
                      key={t.code}
                      title={t.title}
                      holder={t.holder_name}
                      code={t.code}
                      tier={t.category}
                      date={t.starts_at ? dateOnly(t.starts_at) : "Date to be announced"}
                      admits={t.admits}
                      used={t.status === "checked_in"}
                      qr={await QRCode.toDataURL(signTicket(t.code), { width: 440, margin: 4 })}
                    />
                  )),
                )}
              </div>
            </section>
          );
        }),
      )}
    </>
  );
}
