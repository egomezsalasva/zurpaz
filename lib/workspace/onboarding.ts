import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { ensureWorkspace, withWorkspace } from "@/lib/workspace/workspace";

export type OnboardingState = {
  completedAt: string | null;
};

export async function isOnboardingComplete(): Promise<boolean> {
  const { workspace } = await ensureWorkspace();
  return Boolean(workspace.onboardingCompletedAt);
}

/** Where signed-in users should land after auth or from the marketing CTA. */
export async function getPostAuthPath(): Promise<
  "/onboarding" | "/dashboard/visibility"
> {
  return (await isOnboardingComplete())
    ? "/dashboard/visibility"
    : "/onboarding";
}

export async function markOnboardingComplete(): Promise<OnboardingState> {
  return withWorkspace(async ({ workspace }) => {
    const completedAt = new Date();
    const db = getDb();
    await db
      .update(workspaces)
      .set({ onboardingCompletedAt: completedAt })
      .where(eq(workspaces.clerkOrgId, workspace.clerkOrgId));

    return { completedAt: completedAt.toISOString() };
  });
}
