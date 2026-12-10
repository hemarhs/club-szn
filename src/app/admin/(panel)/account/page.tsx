import { requirePage } from "@/server/auth";
import { ROLE_LABEL, PERMISSIONS } from "@/lib/permissions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Field, PageHeader, Panel, ui as s } from "@/components/admin/ui";
import { changePasswordAction } from "@/app/admin/actions/auth";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const admin = await requirePage();
  return (
    <>
      <PageHeader eyebrow="Account" title={admin.name} description={`${admin.email} · ${ROLE_LABEL[admin.role]}`} />
      <div className={s.cols2}>
        <Panel title="Change your password">
          <ActionForm action={changePasswordAction} submitLabel="Change password" reset>
            <Field label="Current password">
              <input className={s.input} name="current" type="password" autoComplete="current-password" required />
            </Field>
            <Field label="New password" help="At least 10 characters with letters and a number. Other devices are signed out.">
              <input className={s.input} name="password" type="password" autoComplete="new-password" required minLength={10} />
            </Field>
            <Field label="Confirm new password">
              <input className={s.input} name="confirm" type="password" autoComplete="new-password" required minLength={10} />
            </Field>
          </ActionForm>
        </Panel>
        <Panel title="Your access">
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }} className={s.muted}>
            {[...admin.permissions].map((p) => (
              <li key={p}>{PERMISSIONS[p]}</li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
