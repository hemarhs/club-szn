import s from "./admin.module.css";

export function SetupRequired() {
  return (
    <div className={s.notice} data-tone="warn">
      <b>The admin dashboard isn&apos;t connected to a database yet.</b>
      <div>
        Set <code>DATABASE_URL</code> (and the other variables in <code>.env.example</code>), run <code>npm run db:migrate</code>, then
        create the first Super Admin with <code>npm run admin:create</code>. See <code>docs/ADMIN_SETUP.md</code>.
      </div>
    </div>
  );
}
