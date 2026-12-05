import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import type {
  DiscoveredSourcesStore,
  OpportunitySourceStatus,
  OpportunitySourceStatuses,
} from "@/lib/recommendations/sources/recommendation-sources";
import { ensureWorkspace, withWorkspace } from "@/lib/workspace/workspace";

export type {
  OpportunitySourceStatus,
  OpportunitySourceStatuses,
} from "@/lib/recommendations/sources/recommendation-sources";

export async function readOpportunitySourceStatuses(): Promise<OpportunitySourceStatuses> {
  const { workspace } = await ensureWorkspace();
  return { ...(workspace.opportunitySources?.statuses ?? {}) };
}

export async function setOpportunitySourceStatus(
  host: string,
  status: OpportunitySourceStatus,
): Promise<OpportunitySourceStatuses> {
  const trimmed = host.trim().toLowerCase();
  if (!trimmed) throw new Error("Host is required.");

  return withWorkspace(async ({ workspace }) => {
    const current = workspace.opportunitySources;
    const statuses: OpportunitySourceStatuses = {
      ...(current?.statuses ?? {}),
      [trimmed]: status,
    };
    const next: DiscoveredSourcesStore = current
      ? { ...current, statuses }
      : {
          discoveredAt: "",
          competitorKey: "",
          sources: [],
          statuses,
        };

    const db = getDb();
    await db
      .update(workspaces)
      .set({ opportunitySources: next })
      .where(eq(workspaces.id, workspace.id));
    return statuses;
  });
}
