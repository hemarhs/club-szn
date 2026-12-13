import type { Permission } from "@/lib/permissions";

/** Where admins may upload, and the permission each needs. */
export const UPLOAD_FOLDERS: Record<string, Permission> = {
  events: "events.manage",
  gallery: "gallery.manage",
  merchant: "settings.manage",
  brand: "settings.manage",
  site: "settings.manage",
};
