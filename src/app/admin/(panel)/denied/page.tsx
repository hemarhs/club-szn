import Link from "next/link";
import { requirePage } from "@/server/auth";
import { Empty } from "@/components/admin/ui";
import { ROLE_LABEL } from "@/lib/permissions";
import s from "@/components/admin/admin.module.css";

export const metadata = { title: "No access" };

export default async function Denied() {
  const admin = await requirePage();
  const home = admin.permissions.has("dashboard.view") ? "/admin" : "/admin/checkin";
  return (
    <Empty
      title="Your role doesn't include this page"
      body={`You're signed in as ${ROLE_LABEL[admin.role]}. Ask a Super Admin if you need access.`}
      action={
        <Link href={home} className={s.btn}>
          Go to {home === "/admin" ? "overview" : "check-in"}
        </Link>
      }
    />
  );
}
