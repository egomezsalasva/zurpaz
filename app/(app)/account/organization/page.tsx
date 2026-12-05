import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { Organization } from "@/features/account/Organization";
import { PageLoading } from "@/features/shared/PageLoading";
import { readBrand } from "@/lib/brand/brand";
import { readOrgMembers } from "@/lib/workspace/org-members";

export default function AccountOrganizationPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <OrganizationContent />
    </Suspense>
  );
}

async function OrganizationContent() {
  try {
    const [brand, members] = await Promise.all([readBrand(), readOrgMembers()]);
    return <Organization companyName={brand.companyName} members={members} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
