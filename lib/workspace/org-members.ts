import { clerkClient } from "@clerk/nextjs/server";
import { withWorkspace } from "@/lib/workspace/workspace";

export type OrgMember = {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
};

function displayName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  identifier: string | undefined,
): string {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  return name || identifier?.trim() || "Member";
}

export async function readOrgMembers(): Promise<OrgMember[]> {
  return withWorkspace(async ({ workspace }) => {
    const client = await clerkClient();
    const memberships =
      await client.organizations.getOrganizationMembershipList({
        organizationId: workspace.clerkOrgId,
        limit: 100,
        orderBy: "+first_name",
      });

    return memberships.data.map((membership) => {
      const user = membership.publicUserData;
      const identifier = user?.identifier?.trim() ?? "";
      return {
        membershipId: membership.id,
        userId: user?.userId ?? membership.id,
        name: displayName(user?.firstName, user?.lastName, identifier),
        email: identifier,
      };
    });
  });
}
