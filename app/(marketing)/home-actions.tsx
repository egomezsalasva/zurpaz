import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { SignInButton } from "@/app/shell/sign-in-button";
import { getPostAuthPath } from "@/lib/workspace/onboarding";
import styles from "./marketing.module.css";

export async function HomeActions() {
  const { userId } = await auth();

  if (userId) {
    const href = await getPostAuthPath();
    return (
      <Link className={styles.primary} href={href}>
        Open Dashboard
      </Link>
    );
  }

  return <SignInButton className={styles.primary}>Start Now</SignInButton>;
}
