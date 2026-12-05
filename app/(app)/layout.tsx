import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { ActivateOrg } from "@/app/activate-org";
import { CreditsProvider } from "@/app/credits-provider";
import styles from "@/app/page.module.css";
import { Sidenav } from "@/app/sidenav";
import { Topbar } from "@/app/topbar";
import { PageLoading } from "@/features/shared/PageLoading";
import { roundUsd } from "@/lib/cost";
import { type Credits, DEFAULT_CREDITS } from "@/lib/credits/credit-fields";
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

    return (
      <>
        {orgIdToActivate ? <ActivateOrg orgId={orgIdToActivate} /> : null}
        <AppShell
          companyName={companyNameFromWorkspace(workspace)}
          credits={creditsFromWorkspace(workspace)}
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

function creditsFromWorkspace(workspace: Workspace): Credits {
  return {
    balanceUsd: roundUsd(Number(workspace.creditsBalanceUsd)),
    startingBalanceUsd: roundUsd(Number(workspace.startingBalanceUsd)),
  };
}
