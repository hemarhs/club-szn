import { requirePage } from "@/server/auth";
import { getSetting } from "@/server/settings";
import { EventForm } from "@/components/admin/EventForm";
import { PageHeader } from "@/components/admin/ui";

export const metadata = { title: "New event" };

export default async function NewEvent() {
  await requirePage("events.manage");
  const defaults = await getSetting("event_defaults");
  return (
    <>
      <PageHeader eyebrow="Events" title="New event" description="Saved as a draft. Add ticket categories next, then publish." />
      <EventForm defaults={defaults} />
    </>
  );
}
