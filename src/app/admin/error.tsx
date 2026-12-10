"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

export default function AdminError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen {...props} home="/admin" />;
}
