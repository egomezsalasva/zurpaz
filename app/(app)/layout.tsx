import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { ActivateOrg } from "@/app/activate-org";
import { CreditsProvider } from "@/app/credits-provider";
import { Sidenav } from "@/app/sidenav";
import { Topbar } from "@/app/topbar";
import { readBrand } from "@/lib/brand";
import { DEFAULT_CREDITS, type Credits } from "@/lib/credit-fields";
import { readCredits } from "@/lib/credits";
import { isOnboardingComplete } from "@/lib/onboarding";
import { ensureWorkspace } from "@/lib/workspace";
import styles from "@/app/page.module.css";

/** Auth/workspace/credits are request-time — no useful static shell above pages. */
export const instant = false;

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AppShell>{children}</AppShell>}>
      <OnboardingAppGate>{children}</OnboardingAppGate>
    </Suspense>
  );
}

async function OnboardingAppGate({ children }: { children: ReactNode }) {
  const { orgIdToActivate } = await ensureWorkspace();
  if (!(await isOnboardingComplete())) {
    redirect("/onboarding");
  }
  return (
    <>
      {orgIdToActivate ? <ActivateOrg orgId={orgIdToActivate} /> : null}
      <AppShell>{children}</AppShell>
    </>
  );
}

function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <Suspense fallback={null}>
          <BrandSidenav />
        </Suspense>
        <Suspense
          fallback={<MainShell credits={DEFAULT_CREDITS}>{children}</MainShell>}
        >
          <CreditsMain>{children}</CreditsMain>
        </Suspense>
      </div>
    </div>
  );
}

async function BrandSidenav() {
  const brand = await readBrand();
  return <Sidenav companyName={brand.companyName} />;
}

async function CreditsMain({ children }: { children: ReactNode }) {
  const credits = await readCredits();
  return <MainShell credits={credits}>{children}</MainShell>;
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
          <div className={styles.panel}>{children}</div>
        </div>
      </div>
    </CreditsProvider>
  );
}
