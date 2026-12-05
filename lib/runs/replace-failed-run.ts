import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { runs } from "@/lib/db/schema";
import type { Run } from "@/lib/runs/run-fields";
import { withWorkspace } from "@/lib/workspace/workspace";

/** Delete a failed run and insert its retry in the same workspace. */
export async function replaceFailedRun(
  failedRunId: string,
  run: Run,
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const existing = await db
      .select()
      .from(runs)
      .where(and(eq(runs.id, failedRunId), eq(runs.workspaceId, workspace.id)))
      .limit(1);
    const row = existing[0];
    if (!row) {
      throw new Error("That failed run was not found.");
    }
    if (row.status !== "failed") {
      throw new Error("Only failed runs can be retried.");
    }
    if (
      row.promptId !== run.promptId ||
      row.engine !== run.engine ||
      (row.sampleId ?? "") !== (run.sampleId ?? "")
    ) {
      throw new Error("Retry does not match the failed run.");
    }
    await db
      .delete(runs)
      .where(and(eq(runs.id, failedRunId), eq(runs.workspaceId, workspace.id)));
    await db.insert(runs).values({
      id: run.id,
      workspaceId: workspace.id,
      promptId: run.promptId,
      promptText: run.promptText,
      country: run.country,
      language: run.language,
      engine: run.engine,
      status: run.status,
      answer: run.answer,
      citations: run.citations,
      mentioned: run.mentioned,
      searched: run.searched,
      model: run.model,
      createdAt: new Date(run.createdAt),
      error: run.error,
      costUsd: run.costUsd === null ? null : run.costUsd.toFixed(6),
      costSource: run.costSource,
      feeUsd: run.feeUsd === null ? null : run.feeUsd.toFixed(6),
      sampleId: run.sampleId,
      potentialCompetitors: run.potentialCompetitors,
    });
  });
}
