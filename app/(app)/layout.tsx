import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { ActivateOrg } from "@/app/shell/activate-org";
import styles from "@/app/shell/app-chrome.module.css";
import { CreditsProvider } from "@/app/shell/credits-provider";
import { Sidenav } from "@/app/shell/sidenav";
import { Topbar } from "@/app/shell/topbar";
import { PageLoading } from "@/features/shared/PageLoading";
import { type Credits, DEFAULT_CREDITS } from "@/lib/credits/credit-fields";
import { clampCreditsToSpendable } from "@/lib/credits/credit-spendable";
import type { Workspace } from "@/lib/db/schema";
import { isTemporaryOrgName } from "@/lib/workspace/org-name";
import { withWorkspace } from "@/lib/workspace/workspace";

/** Auth/workspace/credits are request-time — no useful static shell above pages. */
export const instant = false;

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <AppShell companyName="" credits={DEFAULT_CREDITS}>
          <PageLoading />
        </AppShell>
      }
    >
      <OnboardingAppGate>{children}</OnboardingAppGate>
    </Suspense>
  );
}

async function OnboardingAppGate({ children }: { children: ReactNode }) {
  return withWorkspace(async ({ workspace, orgIdToActivate }) => {
    if (!workspace.onboardingCompletedAt) {
      redirect("/onboarding");
    }

    const { credits } = await clampCreditsToSpendable(workspace);

    return (
      <>
        {orgIdToActivate ? <ActivateOrg orgId={orgIdToActivate} /> : null}
        <AppShell
          companyName={companyNameFromWorkspace(workspace)}
          credits={credits}
        >
          {children}
        </AppShell>
      </>
    );
  });
}

function AppShell({
  companyName,
  credits,
  children,
}: {
  companyName: string;
  credits: Credits;
  children: ReactNode;
}) {
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <Sidenav companyName={companyName} />
        <MainShell credits={credits}>{children}</MainShell>
      </div>
    </div>
  );
}

function MainShell({
  credits,
  children,
}: {
  credits: Credits;
  children: ReactNode;
}) {
  return (
    <CreditsProvider initial={credits}>
      <div className={styles.main}>
        <Topbar />
        <div className={styles.content}>
          <div className={styles.panel} data-app-panel>
            {children}
          </div>
        </div>
      </div>
    </CreditsProvider>
  );
}

function companyNameFromWorkspace(workspace: Workspace): string {
  const brand = workspace.brand;
  if (
    brand &&
    typeof brand === "object" &&
    typeof brand.companyName === "string" &&
    brand.companyName.trim() &&
    !isTemporaryOrgName(brand.companyName)
  ) {
    return brand.companyName.trim();
  }
  const workspaceName = workspace.name?.trim() ?? "";
  return isTemporaryOrgName(workspaceName) ? "" : workspaceName;
}
