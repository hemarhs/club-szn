/**
 * Role-based access control. Shared by the server (enforcement) and the
 * admin UI (hiding what a role can't use). The server is the authority:
 * every page, server action and route handler calls requireAdmin(permission).
 */
export const ROLES = ["super_admin", "event_manager", "checkin_staff"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  event_manager: "Event Manager",
  checkin_staff: "Check-in Staff",
};

export const PERMISSIONS = {
  "dashboard.view": "See the dashboard",
  "finance.view": "See revenue figures",
  "events.manage": "Create, edit and publish events",
  "bookings.view": "See bookings",
  "bookings.manage": "Cancel bookings, add notes, track refunds",
  "payments.view": "See payment records",
  "payments.verify": "Verify or reject payments",
  "customers.view": "See customers",
  "customers.manage": "Add notes to customers",
  "data.export": "Export bookings, customers and waitlists",
  "waitlist.manage": "Manage waitlists",
  "gallery.manage": "Manage galleries",
  "checkin.scan": "Check in tickets",
  "checkin.all_events": "Check in at any event",
  "notifications.manage": "Edit notification templates",
  "settings.manage": "Change brand, payment and system settings",
  "admins.manage": "Manage admin accounts",
  "audit.view": "Read the activity log",
} as const;
export type Permission = keyof typeof PERMISSIONS;

const ALL = Object.keys(PERMISSIONS) as Permission[];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  super_admin: ALL,
  event_manager: [
    "dashboard.view",
    "events.manage",
    "bookings.view",
    "bookings.manage",
    "customers.view",
    "customers.manage",
    "waitlist.manage",
    "gallery.manage",
    "checkin.scan",
    "checkin.all_events",
  ],
  checkin_staff: ["checkin.scan"],
};

/** Permissions a Super Admin may add on top of a role (never admin/settings control). */
export const GRANTABLE: Permission[] = [
  "finance.view",
  "payments.view",
  "payments.verify",
  "data.export",
  "notifications.manage",
  "audit.view",
  "bookings.view",
  "checkin.all_events",
];

export function permissionsFor(role: Role, extra: readonly string[] = []): Set<Permission> {
  const set = new Set<Permission>(ROLE_PERMISSIONS[role] ?? []);
  if (role !== "super_admin") {
    for (const p of extra) if ((GRANTABLE as string[]).includes(p)) set.add(p as Permission);
  }
  // Verifying needs to see the payment.
  if (set.has("payments.verify")) set.add("payments.view");
  return set;
}
