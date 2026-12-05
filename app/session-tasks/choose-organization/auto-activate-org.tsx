"use client";

import { useOrganizationList, useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { temporaryOrgName } from "@/lib/workspace/org-name";
import { POST_AUTH_PATH } from "@/lib/workspace/post-auth-path";

/** Completes the choose-organization session task with zero UI choices. */
export function AutoActivateOrg() {
  const router = useRouter();
  const { user, isLoaded: userLoaded } = useUser();
  const { isLoaded, createOrganization, setActive, userMemberships } =
    useOrganizationList({
      userMemberships: { infinite: true },
    });
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !isLoaded || !userLoaded) return;
    if (!setActive || !createOrganization) return;
    if (userMemberships?.isLoading) return;

    started.current = true;

    void (async () => {
      try {
        const existing = userMemberships?.data?.[0]?.organization;
        if (existing) {
          await setActive({ organization: existing.id });
          router.replace(POST_AUTH_PATH);
          return;
        }

        const org = await createOrganization({
          name: temporaryOrgName(user?.username),
        });
        await setActive({ organization: org.id });
        router.replace(POST_AUTH_PATH);
      } catch (err) {
        started.current = false;
        setError(
          err instanceof Error
            ? err.message
            : "Could not set up your workspace. Try signing in again.",
        );
      }
    })();
  }, [
    isLoaded,
    userLoaded,
    setActive,
    createOrganization,
    userMemberships,
    user?.username,
    router,
  ]);

  if (error) {
    return <p>{error}</p>;
  }

  return <p>Setting up your workspace…</p>;
}
