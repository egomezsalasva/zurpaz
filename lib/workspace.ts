import { auth, clerkClient } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { workspaces, type Workspace } from "@/lib/db/schema";
import { temporaryOrgName } from "@/lib/org-name";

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
    .values({ clerkOrgId, name })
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

/** Resolve Clerk org for the signed-in user and upsert the Neon workspaces row. */
export async function ensureWorkspace(): Promise<EnsureWorkspaceResult> {
  const { userId, orgId } = await auth();
  if (!userId) {
    throw new Error("Not signed in.");
  }

  const { clerkOrgId, name } = await resolveClerkOrg(userId, orgId ?? null);
  const workspace = await upsertWorkspace(clerkOrgId, name);

  return {
    workspace,
    orgIdToActivate: orgId ? null : clerkOrgId,
  };
}

/** Rename the active Clerk org + Neon workspace to the onboarding company name. */
export async function renameWorkspaceToCompany(
  companyName: string,
): Promise<void> {
  const name = companyName.trim();
  if (!name) {
    throw new Error("Company name is required.");
  }

  const { workspace } = await ensureWorkspace();
  const client = await clerkClient();
  await client.organizations.updateOrganization(workspace.clerkOrgId, {
    name,
  });

  const db = getDb();
  await db
    .update(workspaces)
    .set({ name })
    .where(eq(workspaces.clerkOrgId, workspace.clerkOrgId));
}
