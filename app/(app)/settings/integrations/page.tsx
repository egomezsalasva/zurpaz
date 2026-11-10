import { Suspense } from "react";
import { SettingsIntegrations } from "@/features/settings/Integrations";
import { PageLoading } from "@/features/shared/PageLoading";

export default function SettingsIntegrationsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <SettingsIntegrations />
    </Suspense>
  );
}
