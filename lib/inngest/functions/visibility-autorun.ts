import { RetryAfterError } from "inngest";
import { inngest } from "@/lib/inngest/client";
import { isRateLimitError } from "@/lib/rate-limit";
import {
  finalizeVisibilityAutorun,
  listDueVisibilityAutorunWorkspaces,
  prepareVisibilityAutorun,
  runVisibilityAutorunPrompt,
} from "@/lib/visibility-autorun-job";

export const VISIBILITY_AUTORUN_WORKSPACE_EVENT =
  "visibility/autorun.workspace" as const;

/** Hourly: list due orgs and fan out one event each (no LLM work here). */
export const visibilityAutorunDispatch = inngest.createFunction(
  {
    id: "visibility-autorun-dispatch",
    name: "Visibility autorun dispatch",
    triggers: [{ cron: "0 * * * *" }],
  },
  async ({ step }) => {
    const due = await step.run("list-due", async () =>
      listDueVisibilityAutorunWorkspaces(),
    );

    if (due.length === 0) {
      return { dispatched: 0, workspaceIds: [] as string[] };
    }

    await step.sendEvent(
      "fan-out-workspaces",
      due.map((workspace) => ({
        name: VISIBILITY_AUTORUN_WORKSPACE_EVENT,
        data: { workspaceId: workspace.id },
      })),
    );

    return {
      dispatched: due.length,
      workspaceIds: due.map((workspace) => workspace.id),
    };
  },
);

/**
 * One workspace sample: prepare → one step per prompt (engines in parallel)
 * → finalize. Survives Vercel 300s by checkpointing between prompts.
 */
export const visibilityAutorunWorkspace = inngest.createFunction(
  {
    id: "visibility-autorun-workspace",
    name: "Visibility autorun workspace",
    triggers: [{ event: VISIBILITY_AUTORUN_WORKSPACE_EVENT }],
    concurrency: [{ key: "event.data.workspaceId", limit: 1 }],
    retries: 5,
  },
  async ({ event, step }) => {
    const workspaceId =
      typeof event.data?.workspaceId === "string" ? event.data.workspaceId : "";
    if (!workspaceId) {
      return { status: "skipped" as const, reason: "Missing workspaceId." };
    }

    const prepared = await step.run("prepare", async () =>
      prepareVisibilityAutorun(workspaceId),
    );

    if (!prepared.ok) {
      return {
        workspaceId,
        status: prepared.status,
        reason: prepared.reason,
      };
    }

    let completedRuns = 0;
    for (const prompt of prepared.prompts) {
      const result = await step.run(`prompt:${prompt.id}`, async () => {
        try {
          return await runVisibilityAutorunPrompt({
            workspaceId: prepared.workspaceId,
            sampleId: prepared.sampleId,
            prompt,
            brand: prepared.brand,
          });
        } catch (error) {
          if (isRateLimitError(error)) {
            throw new RetryAfterError(error.message, error.retryAfterMs, {
              cause: error,
            });
          }
          throw error;
        }
      });
      completedRuns += result.completedRuns;
    }

    return step.run("finalize", async () =>
      finalizeVisibilityAutorun({
        workspaceId: prepared.workspaceId,
        cadence: prepared.cadence,
        nowIso: prepared.nowIso,
        completedRuns,
      }),
    );
  },
);
