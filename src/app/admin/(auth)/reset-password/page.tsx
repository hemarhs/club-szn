import Link from "next/link";
import { isDbConfigured } from "@/server/db";
import { resetPasswordAction } from "../../actions/auth";
import { ActionForm } from "@/components/admin/ActionForm";
import { Field, Notice } from "@/components/admin/ui";
import s from "@/components/admin/admin.module.css";

export const metadata = { title: "Choose a new password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token) {
    return (
      <>
        <Notice tone="bad">This reset link is incomplete. Request a new one.</Notice>
        <Link href="/admin/forgot-password" className={s.muted}>
          Request a reset link
        </Link>
      </>
    );
  }
  return (
    <>
      <div>
        <h1>Choose a new password</h1>
        <p className={s.muted} style={{ marginTop: 6 }}>
          At least 10 characters, with letters and a number. You&apos;ll be signed out everywhere else.
        </p>
      </div>
      <ActionForm submitDisabled={!isDbConfigured()} action={resetPasswordAction} submitLabel="Update password" pendingLabel="Updating…">
        <input type="hidden" name="token" value={token} />
        <Field label="New password">
          <input className={s.input} name="password" type="password" autoComplete="new-password" required minLength={10} />
        </Field>
        <Field label="Confirm new password">
          <input className={s.input} name="confirm" type="password" autoComplete="new-password" required minLength={10} />
        </Field>
      </ActionForm>
    </>
  );
}
