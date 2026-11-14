import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { SignInButton } from "@/app/sign-in-button";
import { getPostAuthPath } from "@/lib/onboarding";
import styles from "./marketing.module.css";

export async function HeaderActions() {
  const { userId } = await auth();

  if (userId) {
    const href = await getPostAuthPath();
    return (
      <Link className={styles.headerCta} href={href}>
        Open Dashboard
      </Link>
    );
  }

  return (
    <>
      <button type="button" className={styles.headerCtaSecondary}>
        Request Access
      </button>
      <SignInButton className={styles.headerCta}>Start</SignInButton>
    </>
  );
}
