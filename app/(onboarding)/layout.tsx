import { type ReactNode, Suspense } from "react";
import { ActivateOrg } from "@/app/shell/activate-org";
import { ensureWorkspace } from "@/lib/workspace/workspace";
import styles from "./onboarding.module.css";

/** Auth/workspace gate — request-time, no useful static shell above children. */
export const instant = false;

export default function OnboardingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<div className={styles.root} />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}

async function WorkspaceShell({ children }: { children: ReactNode }) {
  const { orgIdToActivate } = await ensureWorkspace();
  return (
    <div className={styles.root}>
      {orgIdToActivate ? <ActivateOrg orgId={orgIdToActivate} /> : null}
      {children}
    </div>
  );
}
