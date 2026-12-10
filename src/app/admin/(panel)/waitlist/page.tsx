import { requirePage } from "@/server/auth";
import { eventOptions, PAGE_SIZE } from "@/server/queries";
import { listWaitlist } from "@/server/queries2";
import { dateTime } from "@/lib/money";
import { WAITLIST_STATUS } from "@/lib/status";
import { ActionForm } from "@/components/admin/ActionForm";
import { Empty, Notice, PageHeader, Pager, Panel, Pill, ui as s, withParams } from "@/components/admin/ui";
import { IDownload } from "@/components/admin/icons";
import { setWaitlistStatusAction } from "@/app/admin/actions/ops";

export const metadata = { title: "Waitlist" };

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<{ event?: string; status?: string; q?: string; page?: string }> }) {
  const admin = await requirePage("waitlist.manage");
  const sp = await searchParams;
  const [{ rows, total, page }, events] = await Promise.all([listWaitlist(sp), eventOptions()]);
  const cur = sp as Record<string, string | undefined>;
  return (
    <>
      <PageHeader
        eyebrow="Manage"
        title="Waitlist"
        description="People waiting for sold-out events. Joining doesn't reserve anything: contact them when seats are released and they book normally."
        actions={
          admin.permissions.has("data.export") ? (
            <a className={s.btn} href={withParams("/api/admin/export/waitlist", cur, { page: undefined })}>
              <IDownload /> Export CSV
            </a>
          ) : undefined
        }
      />
      <Notice>Never promise a ticket to someone on the waitlist until seats are actually available. Send them the event link; their booking is confirmed only after payment is verified.</Notice>
      <form className={s.filters} action="/admin/waitlist">
        <label className={`${s.field} ${s.search}`}>
          <span className={s.label}>Search</span>
          <input className={s.input} name="q" defaultValue={sp.q} placeholder="Name, email or phone" />
        </label>
        <label className={s.field}>
          <span className={s.label}>Event</span>
          <select className={s.input} name="event" defaultValue={sp.event ?? ""}>
            <option value="">All events</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>{e.title}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span className={s.label}>Status</span>
          <select className={s.input} name="status" defaultValue={sp.status ?? ""}>
            <option value="">Any</option>
            {Object.entries(WAITLIST_STATUS).map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </label>
        <button className={`${s.btn} ${s.primary}`}>Apply</button>
      </form>
      <Panel flush>
        {rows.length === 0 ? (
          <Empty title="No one on the waitlist" body="When an event or ticket category sells out, customers can join from the event page." />
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table} data-stack="true">
                <thead>
                  <tr>
                    <th className={s.num}>#</th>
                    <th>Person</th>
                    <th>Event · preference</th>
                    <th className={s.num}>Wants</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th>Update</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((w) => (
                    <tr key={w.id}>
                      <td data-label="Position" className={s.num}>{w.position ?? "—"}</td>
                      <td data-primary="true">
                        <b>{w.name}</b>
                        <span className={s.sub}>{w.email} · {w.phone}</span>
                      </td>
                      <td data-label="Event">
                        {w.event_title}
                        <span className={s.sub}>{w.category ?? "Any ticket"}</span>
                      </td>
                      <td data-label="Wants" className={s.num}>{w.quantity}</td>
                      <td data-label="Joined">{dateTime(w.created_at)}</td>
                      <td data-label="Status"><Pill status={w.status} label={WAITLIST_STATUS[w.status as keyof typeof WAITLIST_STATUS]} /></td>
                      <td data-label="Update">
                        <ActionForm action={setWaitlistStatusAction} submitLabel="Set" variant="default" className={s.formActions}>
                          <input type="hidden" name="id" value={w.id} />
                          <select className={s.input} name="status" defaultValue={w.status} aria-label="Status" style={{ minHeight: 32, width: 170 }}>
                            {Object.entries(WAITLIST_STATUS).map(([k, l]) => (
                              <option key={k} value={k}>{l}</option>
                            ))}
                          </select>
                        </ActionForm>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager base="/admin/waitlist" params={cur} page={page} pageSize={PAGE_SIZE} total={total} />
          </>
        )}
      </Panel>
    </>
  );
}
