import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { SignInButton } from "@/app/shell/sign-in-button";
import { getPostAuthPath } from "@/lib/workspace/onboarding";
import styles from "./marketing.module.css";
import { RequestAccessButton } from "./RequestAccessButton";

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
      <RequestAccessButton />
      <SignInButton className={styles.headerCta}>Start</SignInButton>
    </>
  );
}
