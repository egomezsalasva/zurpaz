import { redirect } from "next/navigation";

/** GitLab integrations UI is parked; keep the route so old links don't 404. */
export default function SettingsIntegrationsPage() {
  redirect("/settings/brand");
}
