import { withWorkspace } from "@/lib/workspace/workspace";

/** Clerk organization id for the view-only demo account (`DEMO_CLERK_ORG_ID`). */
export function demoClerkOrgId(): string | null {
  const id = process.env.DEMO_CLERK_ORG_ID?.trim();
  return id || null;
}

export function isDemoOrg(clerkOrgId: string): boolean {
  const demo = demoClerkOrgId();
  return demo !== null && clerkOrgId === demo;
}

export function demoBlockedResponse(): Response {
  return Response.json(
    { error: "Demo account is view-only." },
    { status: 403 },
  );
}

/** Returns a 403 response when the active workspace is the demo org. */
export async function rejectIfDemoWorkspace(): Promise<Response | null> {
  return withWorkspace(async ({ workspace }) => {
    if (!isDemoOrg(workspace.clerkOrgId)) return null;
    return demoBlockedResponse();
  });
}
