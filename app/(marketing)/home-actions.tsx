import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import styles from "./marketing.module.css";

export async function HomeActions() {
  const { userId } = await auth();

  if (userId) {
    return (
      <div className={styles.actions}>
        <Link className={styles.primary} href="/dashboard/visibility">
          Open dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className={styles.actions}>
      <Link className={styles.primary} href="/sign-up">
        Get started
      </Link>
      <Link className={styles.secondary} href="/sign-in">
        Sign in
      </Link>
    </div>
  );
}
