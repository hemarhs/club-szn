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
  // Sidebar badges only: if the database is slow, show no badge rather than failing every admin page.
  const count = (q: PromiseLike<{ n: number }[]>, what: string) =>
    Promise.resolve(q).then(
      (rows) => rows[0]?.n ?? 0,
      (e) => {
        console.error(`[admin] ${what} badge failed:`, e?.message ?? e);
        return 0;
      },
    );
  const [pending, unread] = await Promise.all([
    admin.permissions.has("payments.view")
      ? count(sql<{ n: number }[]>`select count(*)::int as n from payments where status in ('verification_pending', 'payment_submitted')`, "payments")
      : 0,
    count(
      sql<{ n: number }[]>`select count(*)::int as n from notifications where channel = 'dashboard' and read_at is null
                         and created_at > now() - interval '14 days'`,
      "notifications",
    ),
  ]);
  return (
    <AdminShell
      admin={{ name: admin.name, email: admin.email, role: admin.role }}
      permissions={[...admin.permissions]}
      pendingPayments={pending}
      unread={admin.permissions.has("payments.view") || admin.permissions.has("bookings.view") ? unread : 0}
      logout={logoutAction}
    >
      {children}
    </AdminShell>
  );
}
