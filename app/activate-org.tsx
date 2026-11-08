"use client";

import { useAuth, useOrganizationList } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Activates a Clerk org in the browser session when the server has no active orgId yet. */
export function ActivateOrg({ orgId }: { orgId: string }) {
  const { isLoaded: authLoaded, orgId: activeOrgId } = useAuth();
  const { isLoaded, setActive } = useOrganizationList();
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !authLoaded || !isLoaded || !setActive) return;
    if (activeOrgId === orgId) return;
    started.current = true;
    void setActive({ organization: orgId }).then(() => {
      router.refresh();
    });
  }, [authLoaded, isLoaded, setActive, activeOrgId, orgId, router]);

  return null;
}
