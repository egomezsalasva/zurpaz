import { PageLoading } from "@/features/shared/PageLoading";
import styles from "@/features/onboarding/onboarding.module.css";

export default function OnboardingLoading() {
  return (
    <main className={styles.frame}>
      <PageLoading />
    </main>
  );
}
