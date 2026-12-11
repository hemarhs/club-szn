import { isDbConfigured } from "@/server/db";
import { SetupRequired } from "@/components/admin/SetupRequired";
import { LoginShell } from "@/components/layout/LoginShell";
import shell from "@/components/layout/LoginShell.module.css";
import s from "@/components/admin/admin.module.css";

export const dynamic = "force-dynamic";
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const ready = isDbConfigured();
  return (
    <div className={s.shell} style={{ display: "block" }}>
      <LoginShell staff>
        {!ready && <SetupRequired />}
        <div className={shell.step}>
          {children}
        </div>
      </LoginShell>
    </div>
  );
}
