"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Permission } from "@/lib/permissions";
import {
  IActivity,
  IBell,
  IBookings,
  ICheckin,
  ICustomers,
  IEvents,
  IGallery,
  ISiteImages,
  ILogout,
  IMenu,
  IOverview,
  IPayments,
  ISettings,
  IWaitlist,
  IExternal,
} from "./icons";
import s from "./admin.module.css";

type Item = { href: string; label: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; perm: Permission; badge?: "payments" };
const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Operate",
    items: [
      { href: "/admin", label: "Overview", icon: IOverview, perm: "dashboard.view" },
      { href: "/admin/payments", label: "Payments", icon: IPayments, perm: "payments.view", badge: "payments" },
      { href: "/admin/bookings", label: "Bookings", icon: IBookings, perm: "bookings.view" },
      { href: "/admin/checkin", label: "Check-in", icon: ICheckin, perm: "checkin.scan" },
    ],
  },
  {
    label: "Manage",
    items: [
      { href: "/admin/events", label: "Events", icon: IEvents, perm: "events.manage" },
      { href: "/admin/customers", label: "Customers", icon: ICustomers, perm: "customers.view" },
      { href: "/admin/waitlist", label: "Waitlist", icon: IWaitlist, perm: "waitlist.manage" },
      { href: "/admin/gallery", label: "Gallery", icon: IGallery, perm: "gallery.manage" },
      { href: "/admin/site-images", label: "Site images", icon: ISiteImages, perm: "settings.manage" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/admin/notifications", label: "Notifications", icon: IBell, perm: "notifications.manage" },
      { href: "/admin/activity", label: "Activity log", icon: IActivity, perm: "audit.view" },
      { href: "/admin/settings", label: "Settings", icon: ISettings, perm: "settings.manage" },
    ],
  },
];

const ROLE: Record<string, string> = { super_admin: "Super Admin", event_manager: "Event Manager", checkin_staff: "Check-in Staff" };

export function AdminShell({
  admin,
  permissions,
  pendingPayments,
  unread,
  logout,
  children,
}: {
  admin: { name: string; email: string; role: string };
  permissions: Permission[];
  pendingPayments: number;
  unread: number;
  logout: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const perms = new Set(permissions);
  const all = GROUPS.flatMap((g) => g.items);
  const current = all
    .filter((i) => (i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href)))
    .sort((a, b) => b.href.length - a.href.length)[0];

  return (
    <div className={s.shell}>
      <aside className={s.side} data-open={open} aria-label="Admin navigation">
        <div className={s.brand}>
          <span className={s.brandMark}>
            CLUB <span>SZN</span>
          </span>
          <span className={s.brandTag}>Admin</span>
        </div>
        <nav className={s.nav}>
          {GROUPS.map((g) => {
            const items = g.items.filter((i) => perms.has(i.perm));
            if (!items.length) return null;
            return (
              <div key={g.label}>
                <p className={s.navGroup}>{g.label}</p>
                {items.map((i) => (
                  <Link key={i.href} href={i.href} className={s.navLink} aria-current={current?.href === i.href ? "page" : undefined}>
                    <i.icon />
                    {i.label}
                    {i.badge === "payments" && pendingPayments > 0 && <span className={s.navBadge}>{pendingPayments}</span>}
                  </Link>
                ))}
              </div>
            );
          })}
          <p className={s.navGroup}>Site</p>
          <a href="/" target="_blank" rel="noopener" className={s.navLink}>
            <IExternal />
            View public site
          </a>
        </nav>
        <div className={s.sideFoot}>
          <div className={s.who}>
            <b title={admin.email}>{admin.name}</b>
            <span>{ROLE[admin.role] ?? admin.role}</span>
          </div>
          <Link href="/admin/account" className={`${s.btn} ${s.sm} ${s.ghost} ${s.block}`}>
            My account
          </Link>
          <form action={logout}>
            <button type="submit" className={`${s.btn} ${s.sm} ${s.block}`}>
              <ILogout /> Sign out
            </button>
          </form>
        </div>
      </aside>
      {open && <button aria-label="Close menu" onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 35, background: "transparent", border: 0 }} />}
      <div className={s.main}>
        <header className={s.top}>
          <button type="button" className={s.menuBtn} onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
            <IMenu width={20} height={20} />
          </button>
          <span className={s.crumb}>{current?.label ?? "Admin"}</span>
          <div className={s.topRight}>
            {perms.has("payments.view") && pendingPayments > 0 && (
              <Link href="/admin/payments?status=review" className={`${s.btn} ${s.sm}`}>
                {pendingPayments} to verify
              </Link>
            )}
            <Link href="/admin/notifications?tab=alerts" className={`${s.btn} ${s.sm} ${s.ghost}`} aria-label={`Alerts${unread ? `, ${unread} new` : ""}`}>
              <IBell />
              {unread > 0 && <span className={s.navBadge}>{unread}</span>}
            </Link>
          </div>
        </header>
        <main className={s.content} id="admin-main">
          {children}
        </main>
      </div>
    </div>
  );
}
