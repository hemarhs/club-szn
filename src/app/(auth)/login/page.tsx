import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginShell } from "@/components/layout/LoginShell";
import { LoginForm } from "@/features/member/LoginForm";
import { getMember, memberAuthReady } from "@/server/member-auth";
import { getAdmin } from "@/server/auth";
import { isDbConfigured } from "@/server/db";
import { memberNext } from "@/lib/member-auth";
export const metadata = { title: "Member sign in", robots: { index: false, follow: false } };
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const q = await searchParams,
    next = memberNext(q.next);
  if (isDbConfigured() && (await getAdmin())) redirect("/admin");
  if (await getMember()) redirect(next);
  return (
    <LoginShell>
      <LoginForm ready={memberAuthReady()} next={next} callbackError={q.error === "callback"} />
      <Link className="link-arrow" href="/admin/login">
        Team password sign-in →
      </Link>
    </LoginShell>
  );
}
