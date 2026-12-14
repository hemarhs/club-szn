import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { canCheckInEvent, requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { checkinStats } from "@/server/checkin";
import { timeOnly } from "@/lib/money";
import { PageHeader, Panel, Pill, Stat, ui as s } from "@/components/admin/ui";
import { Scanner } from "@/components/admin/Scanner";
import { scanTicketAction } from "@/app/admin/actions/ops";

export const metadata = { title: "Scanner" };

const LABEL: Record<string, string> = {
  admitted: "Admitted",
  already_checked_in: "Already used",
  invalid: "Invalid",
  wrong_event: "Wrong event",
  unpaid: "Unpaid",
  cancelled: "Cancelled",
};

export default async function CheckinEvent({ params }: { params: Promise<{ eventId: string }> }) {
  const admin = await requirePage("checkin.scan");
  const { eventId } = await params;
  if (!z.uuid().safeParse(eventId).success) notFound();
  if (!canCheckInEvent(admin, eventId)) redirect("/admin/denied");
  const sql = db();
  const [e] = await sql<{ id: string; title: string }[]>`select id, title from events where id = ${eventId}`;
  if (!e) notFound();
  const [stats, recent] = await Promise.all([
    checkinStats(eventId),
    sql<{ id: number; scanned_code: string; result: string; created_at: Date; by: string | null; holder: string | null }[]>`
      select c.id, case when c.result = 'wrong_event' then 'Ticket for another event' else c.scanned_code end as scanned_code,
             c.result, c.created_at, a.name as by, t.holder_name as holder
        from checkins c left join admin_users a on a.id = c.admin_id left join tickets t on t.id = c.ticket_id and t.event_id = c.event_id
       where c.event_id = ${eventId} order by c.created_at desc limit 12`,
  ]);

  return (
    <>
      <PageHeader eyebrow="Check-in" title={e.title} />
      <div className={s.stats}>
        <Stat label="Tickets sold" value={stats.issued} hint={stats.people !== stats.issued ? `${stats.people} people` : undefined} />
        <Stat label="Checked in" value={stats.checked_in} hint={`${stats.people_in} people`} />
        <Stat label="Still to arrive" value={stats.remaining} />
        <Stat label="Arrived" value={`${stats.percent}%`} hint={<span className={s.progress} style={{ display: "block", marginTop: 6 }}><span style={{ width: `${stats.percent}%` }} /></span>} />
      </div>
      <div className={s.cols2}>
        <Panel title="Scan">
          <Scanner eventId={e.id} scan={scanTicketAction} />
        </Panel>
        <Panel title="Recent scans" flush>
          {recent.length ? (
            <ul className={s.feed}>
              {recent.map((r) => (
                <li key={r.id}>
                  <span>
                    {r.holder ?? <span className={s.mono}>{r.scanned_code.slice(0, 24)}</span>}
                    <span className={s.sub}>{r.by ?? ""}</span>
                  </span>
                  <time>{timeOnly(r.created_at)}</time>
                  <Pill status={r.result} label={LABEL[r.result]} />
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.faint} style={{ padding: 18 }}>No scans yet.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
