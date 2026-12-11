import Link from "next/link";
import { isDbConfigured } from "@/server/db";
import { forgotPasswordAction } from "../../actions/auth";
import { ActionForm } from "@/components/admin/ActionForm";
import { Field } from "@/components/admin/ui";
import s from "@/components/admin/admin.module.css";

export const metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <>
      <div>
        <h1>Reset your password</h1>
        <p className={s.muted} style={{ marginTop: 6 }}>
          We&apos;ll email a one-hour reset link to the address on your admin account. If email isn&apos;t set up yet, a Super Admin can
          create a reset link for you from Settings → Admins.
        </p>
      </div>
      <ActionForm submitDisabled={!isDbConfigured()} action={forgotPasswordAction} submitLabel="Send reset link" pendingLabel="Sending…" reset>
        <Field label="Email">
          <input className={s.input} name="email" type="email" autoComplete="username" required />
        </Field>
      </ActionForm>
      <Link href="/admin/login" className={s.muted} style={{ fontSize: 13 }}>
        Back to sign in
      </Link>
    </>
  );
}
