import Link from "next/link";
import { isDbConfigured } from "@/server/db";
import { SetupRequired } from "@/components/admin/SetupRequired";
import s from "@/components/admin/admin.module.css";

export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${s.shell} ${s.auth}`} style={{ display: "grid" }}>
      <div className={s.authCard}>
        <Link href="/" className={s.brandMark} style={{ textDecoration: "none", color: "inherit" }}>
          CLUB <span>SZN</span>
        </Link>
        {isDbConfigured() ? children : <SetupRequired />}
      </div>
    </div>
  );
}
