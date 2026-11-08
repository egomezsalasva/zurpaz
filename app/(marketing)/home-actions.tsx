import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { SignInButton } from "@/app/sign-in-button";
import { getPostAuthPath } from "@/lib/onboarding";
import styles from "./marketing.module.css";

export async function HomeActions() {
  const { userId } = await auth();

  if (userId) {
    const href = await getPostAuthPath();
    return (
      <div className={styles.actions}>
        <Link className={styles.primary} href={href}>
          {href === "/onboarding" ? "Continue setup" : "Open dashboard"}
        </Link>
      </div>
    );
  }

  return (
    <div className={styles.actions}>
      <SignInButton className={styles.primary}>Sign in</SignInButton>
    </div>
  );
}
