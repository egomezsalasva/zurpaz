import { Suspense } from "react";
import { SettingsBrand } from "@/features/settings/brand-settings";
import { readBrand } from "@/lib/brand";
import styles from "@/app/page.module.css";

export default function SettingsBrandPage() {
  return (
    <Suspense fallback={<p className={styles.summary}>Loading…</p>}>
      <BrandContent />
    </Suspense>
  );
}

async function BrandContent() {
  try {
    const brand = await readBrand();
    return <SettingsBrand brand={brand} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
