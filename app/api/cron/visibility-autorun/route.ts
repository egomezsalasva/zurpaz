import { after, connection } from "next/server";
import { requireCronAuth } from "@/lib/cron-auth";
import { listDueVisibilityAutorunWorkspaces } from "@/lib/visibility-autorun-job";

/**
 * Dispatcher lists due orgs and fans out; workers do the heavy lifting.
 * maxDuration must cover awaiting parallel worker fetches inside `after`.
 */
export const maxDuration = 300;

export async function GET(request: Request) {
  await connection();

  const denied = requireCronAuth(request);
  if (denied) return denied;

  const secret = process.env.CRON_SECRET!.trim();

  try {
    const due = await listDueVisibilityAutorunWorkspaces();
    const origin = new URL(request.url).origin;
    const workspaceIds = due.map((item) => item.id);

    after(async () => {
      await Promise.allSettled(
        workspaceIds.map(async (workspaceId) => {
          const url = new URL("/api/cron/visibility-autorun/run", origin);
          url.searchParams.set("workspaceId", workspaceId);
          const response = await fetch(url, {
            method: "POST",
            headers: {
              authorization: `Bearer ${secret}`,
            },
            cache: "no-store",
          });
          if (!response.ok) {
            const text = await response.text().catch(() => "");
            console.error(
              `[visibility-autorun] worker ${workspaceId} failed: ${response.status} ${text.slice(0, 200)}`,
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
