import Link from "next/link";
import { redirect } from "next/navigation";
import { isDbConfigured } from "@/server/db";
import { getAdmin } from "@/server/auth";
import { loginAction } from "../../actions/auth";
import { ActionForm } from "@/components/admin/ActionForm";
import { Field, Notice } from "@/components/admin/ui";
import s from "@/components/admin/admin.module.css";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (isDbConfigured() && await getAdmin()) redirect("/admin");
  const { reset } = await searchParams;
  return (
    <>
      <div>
        <h1 className="display display-m">Admin sign in</h1>
        <p className={s.muted} style={{ marginTop: 6 }}>
          For CLUB SZN team members only.
        </p>
      </div>
      {reset && <Notice tone="ok">Password updated. Sign in with your new password.</Notice>}
      <ActionForm submitDisabled={!isDbConfigured()} action={loginAction} submitLabel="Sign in" pendingLabel="Signing in…" success="Signed in.">
        <Field label="Email">
          <input className={s.input} name="email" type="email" autoComplete="username" required autoFocus />
        </Field>
        <Field label="Password">
          <input className={s.input} name="password" type="password" autoComplete="current-password" required />
        </Field>
      </ActionForm>
      <Link href="/admin/forgot-password" className={s.muted} style={{ fontSize: 13 }}>
        Forgot your password?
      </Link>
      <Link className="link-arrow" href="/login">Sign in with email code or Google →</Link>
    </>
  );
}
