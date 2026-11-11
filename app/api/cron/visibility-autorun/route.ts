import { after, connection } from "next/server";
import { requireCronAuth } from "@/lib/cron-auth";
import {
  listDueVisibilityAutorunWorkspaces,
  runVisibilityAutorunForWorkspace,
} from "@/lib/visibility-autorun-job";

/**
 * Lists due orgs, returns immediately, then runs each sample in `after()`.
 *
 * Workers run in-process (not via self-HTTP). Schedule invocations use
 * protected deploy URLs; fetching those URLs from after() was blocked by
 * Deployment Protection and never wrote runs.
 */
export const maxDuration = 300;

export async function GET(request: Request) {
  await connection();

  const denied = requireCronAuth(request);
  if (denied) return denied;

  try {
    const due = await listDueVisibilityAutorunWorkspaces();
    const workspaceIds = due.map((item) => item.id);

    after(async () => {
      await Promise.allSettled(
        workspaceIds.map(async (workspaceId) => {
          try {
            const result = await runVisibilityAutorunForWorkspace(workspaceId);
            console.info(
              `[visibility-autorun] ${workspaceId}: ${JSON.stringify(result)}`,
            );
          } catch (error) {
            const message =
              error instanceof Error ? error.message : "Autorun failed.";
            console.error(
              `[visibility-autorun] ${workspaceId} error: ${message}`,
            );
          }
        }),
      );
    });

    return Response.json({
      checkedAt: new Date().toISOString(),
      dispatched: workspaceIds.length,
      workspaceIds,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Autorun dispatch failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}
