import { and, count, eq, gte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { recommendationTasks, runs, workspaces } from "@/lib/db/schema";
import { withWorkspace } from "@/lib/workspace/workspace";

export type UsageMonthStats = {
  /** e.g. "December 2026" */
  monthLabel: string;
  /** Individual prompt×engine answers this month. */
  runCount: number;
  /** Distinct prompts that ran this month. */
  promptCount: number;
  /** Recommendation tasks created this month. */
  recommendationCount: number;
  /** Opportunity sources from a discovery that ran this month. */
  sourceCount: number;
};

export async function readUsageMonthStats(): Promise<UsageMonthStats> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const since = startOfUtcMonth();
    const monthLabel = formatMonthLabel(since);

    const [monthRuns, recommendationRow, workspaceRow] = await Promise.all([
      db
        .select({
          promptId: runs.promptId,
        })
        .from(runs)
        .where(
          and(eq(runs.workspaceId, workspace.id), gte(runs.createdAt, since)),
        ),
      db
        .select({ total: count() })
        .from(recommendationTasks)
        .where(
          and(
            eq(recommendationTasks.workspaceId, workspace.id),
            gte(recommendationTasks.createdAt, since),
          ),
        )
        .then((rows) => rows[0]),
      db
        .select({ opportunitySources: workspaces.opportunitySources })
        .from(workspaces)
        .where(eq(workspaces.id, workspace.id))
        .limit(1)
        .then((rows) => rows[0]),
    ]);

    const promptIds = new Set(monthRuns.map((row) => row.promptId));

    const store = workspaceRow?.opportunitySources ?? null;
    const discoveredAt =
      store && typeof store.discoveredAt === "string"
        ? Date.parse(store.discoveredAt)
        : Number.NaN;
    const sourceCount =
      Number.isFinite(discoveredAt) &&
      discoveredAt >= since.getTime() &&
      Array.isArray(store?.sources)
        ? store.sources.length
        : 0;

    return {
      monthLabel,
      runCount: monthRuns.length,
      promptCount: promptIds.size,
      recommendationCount: Number(recommendationRow?.total ?? 0),
      sourceCount,
    };
  });
}

function startOfUtcMonth(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function formatMonthLabel(monthStart: Date): string {
  return monthStart.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
