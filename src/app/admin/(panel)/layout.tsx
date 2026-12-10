import { isDbConfigured, db } from "@/server/db";
import { requirePage } from "@/server/auth";
import { AdminShell } from "@/components/admin/AdminShell";
import { SetupRequired } from "@/components/admin/SetupRequired";
import { logoutAction } from "../actions/auth";
import s from "@/components/admin/admin.module.css";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!isDbConfigured()) {
    return (
      <div className={`${s.shell} ${s.auth}`}>
        <div className={s.authCard}>
          <SetupRequired />
        </div>
      </div>
    );
  }
  const admin = await requirePage();
  const sql = db();
  const [[pending], [unread]] = await Promise.all([
    admin.permissions.has("payments.view")
      ? sql<{ n: number }[]>`select count(*)::int as n from payments where status in ('verification_pending', 'payment_submitted')`
      : Promise.resolve([{ n: 0 }]),
    sql<{ n: number }[]>`select count(*)::int as n from notifications where channel = 'dashboard' and read_at is null
                         and created_at > now() - interval '14 days'`,
  ]);
  return (
    <AdminShell
      admin={{ name: admin.name, email: admin.email, role: admin.role }}
      permissions={[...admin.permissions]}
      pendingPayments={pending.n}
      unread={admin.permissions.has("payments.view") || admin.permissions.has("bookings.view") ? unread.n : 0}
      logout={logoutAction}
    >
      {children}
    </AdminShell>
  );
}
