import { NonRetriableError, RetryAfterError } from "inngest";
import { inngest } from "@/lib/inngest/client";
import { isRetryableRateLimitError } from "@/lib/rate-limit";
import {
  finalizeVisibilityAutorun,
  listDueAutorunWorkspaces,
  prepareVisibilityAutorun,
  runVisibilityAutorunPrompt,
} from "@/lib/visibility/visibility-autorun-job";

export const VISIBILITY_AUTORUN_WORKSPACE_EVENT =
  "visibility/autorun.workspace" as const;

/** Hourly: list due orgs and fan out one event each (no LLM work here). */
export const visibilityAutorunDispatch = inngest.createFunction(
  {
    id: "visibility-autorun-dispatch",
    name: "Autorun dispatch",
    triggers: [{ cron: "0 * * * *" }],
  },
  async ({ step }) => {
    const due = await step.run("list-due-autorun-workspaces", async () => {
      try {
        return await listDueAutorunWorkspaces();
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("Neon:")) {
          throw new NonRetriableError(error.message, { cause: error });
        }
        throw error;
      }
    });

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
 * Always finalizes after any persisted runs so a later prompt failure cannot
 * leave the workspace permanently due on the hourly cron.
 */
export const visibilityAutorunWorkspace = inngest.createFunction(
  {
    id: "visibility-autorun-workspace",
    name: "Autorun workspace",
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
    let promptError: unknown = null;
    for (const prompt of prepared.prompts) {
      try {
        const result = await step.run(`prompt:${prompt.id}`, async () => {
          try {
            return await runVisibilityAutorunPrompt({
              workspaceId: prepared.workspaceId,
              sampleId: prepared.sampleId,
              prompt,
              brand: prepared.brand,
            });
          } catch (error) {
            if (isRetryableRateLimitError(error)) {
              throw new RetryAfterError(error.message, error.retryAfterMs, {
                cause: error,
              });
            }
            throw error;
          }
        });
        completedRuns += result.completedRuns;
      } catch (error) {
        promptError = error;
        break;
      }
    }

    const final = await step.run("finalize", async () =>
      finalizeVisibilityAutorun({
        workspaceId: prepared.workspaceId,
        sampleId: prepared.sampleId,
        cadence: prepared.cadence,
        nowIso: prepared.nowIso,
        completedRuns,
        scheduledNextAtIso: prepared.scheduledNextAtIso,
      }),
    );

    if (promptError) {
      const message =
        promptError instanceof Error
          ? promptError.message
          : "Prompt step failed.";
      // Schedule already advanced above; do not replay the whole sample.
      throw new NonRetriableError(message, { cause: promptError });
    }
    return final;
  },
);
