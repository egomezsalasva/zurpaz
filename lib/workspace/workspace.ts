import { auth, clerkClient } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { connection } from "next/server";
import { consumePendingTrialCredit } from "@/lib/credits/trial-credit";
import { getDb, withClerkOrgRls } from "@/lib/db";
import { type Workspace, workspaces } from "@/lib/db/schema";
import { temporaryOrgName } from "@/lib/workspace/org-name";

export type EnsureWorkspaceResult = {
  workspace: Workspace;
  /** Session has no active org yet — client should call setActive with this id. */
  orgIdToActivate: string | null;
};

async function resolveClerkOrg(userId: string, activeOrgId: string | null) {
  const client = await clerkClient();

  if (activeOrgId) {
    try {
      const org = await client.organizations.getOrganization({
        organizationId: activeOrgId,
      });
      return { clerkOrgId: org.id, name: org.name };
    } catch {
      return { clerkOrgId: activeOrgId, name: null as string | null };
    }
  }

  const memberships = await client.users.getOrganizationMembershipList({
    userId,
    limit: 1,
  });
  const first = memberships.data[0];
  if (first) {
    return {
      clerkOrgId: first.organization.id,
      name: first.organization.name,
    };
  }

  const user = await client.users.getUser(userId);
  const org = await client.organizations.createOrganization({
    name: temporaryOrgName(user.username),
    createdBy: userId,
  });
  return { clerkOrgId: org.id, name: org.name };
}

async function upsertWorkspace(
  clerkOrgId: string,
  name: string | null,
): Promise<Workspace> {
  const db = getDb();
  const existing = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.clerkOrgId, clerkOrgId))
    .limit(1);

  if (existing[0]) {
    if (name && existing[0].name !== name) {
      const updated = await db
        .update(workspaces)
        .set({ name })
        .where(eq(workspaces.clerkOrgId, clerkOrgId))
        .returning();
      return updated[0] ?? existing[0];
    }
    return existing[0];
  }

  const inserted = await db
    .insert(workspaces)
    .values({
      clerkOrgId,
      name,
      creditsBalanceUsd: "0",
      startingBalanceUsd: "0",
    })
    .onConflictDoNothing()
    .returning();

  if (inserted[0]) return inserted[0];

  const again = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.clerkOrgId, clerkOrgId))
    .limit(1);
  return again[0]!;
}

/**
 * Resolve the signed-in user's org, set RLS context, upsert the workspace row,
 * then run `fn` in the same transaction.
 */
export async function withWorkspace<T>(
  fn: (result: EnsureWorkspaceResult) => Promise<T>,
): Promise<T> {
  // Cache Components: never share workspace-scoped data across users/requests.
  await connection();

  const { userId, orgId } = await auth();
  if (!userId) {
    throw new Error("Not signed in.");
  }

  const { clerkOrgId, name } = await resolveClerkOrg(userId, orgId ?? null);

  return withClerkOrgRls(clerkOrgId, async () => {
    const workspace = await consumePendingTrialCredit(
      await upsertWorkspace(clerkOrgId, name),
    );
    return fn({
      workspace,
      orgIdToActivate: orgId ? null : clerkOrgId,
    });
  });
}

/** Resolve the signed-in user's org and upsert the workspaces row. */
export async function ensureWorkspace(): Promise<EnsureWorkspaceResult> {
  return withWorkspace(async (result) => result);
}

/** Rename the active org + workspace to the onboarding company name. */
export async function renameWorkspaceToCompany(
  companyName: string,
): Promise<void> {
  const name = companyName.trim();
  if (!name) {
    throw new Error("Company name is required.");
  }

  await withWorkspace(async ({ workspace }) => {
    const client = await clerkClient();
    await client.organizations.updateOrganization(workspace.clerkOrgId, {
      name,
    });

    const db = getDb();
    await db
      .update(workspaces)
      .set({ name })
      .where(eq(workspaces.clerkOrgId, workspace.clerkOrgId));
  });
}
