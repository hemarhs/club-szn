"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

export default function SiteError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen {...props} home="/" />;
}
