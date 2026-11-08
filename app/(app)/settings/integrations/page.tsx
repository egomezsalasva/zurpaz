import { Suspense } from "react";
import { SettingsIntegrations } from "@/features/settings/Integrations";
import styles from "@/app/page.module.css";

export default function SettingsIntegrationsPage() {
  return (
    <Suspense fallback={<p className={styles.summary}>Loading…</p>}>
      <SettingsIntegrations />
    </Suspense>
  );
}
