import { after, connection } from "next/server";
import { requireCronAuth } from "@/lib/cron-auth";
import { listDueVisibilityAutorunWorkspaces } from "@/lib/visibility-autorun-job";

/**
 * Lists due orgs, returns immediately, then POSTs each sample to `/run`
 * on the production domain inside `after()`.
 *
 * Do not fan out to `request.url` / `VERCEL_URL`: schedule hits a protected
 * deploy host, and those self-fetches are blocked by Deployment Protection.
 * Production alias (`VERCEL_PROJECT_PRODUCTION_URL`) accepts CRON_SECRET.
 */
export const maxDuration = 300;

export async function GET(request: Request) {
  await connection();

  const denied = requireCronAuth(request);
  if (denied) return denied;

  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return Response.json(
      { error: "CRON_SECRET is not configured." },
      { status: 500 },
    );
  }
  const origin = resolveAutorunOrigin(request);

  try {
    const due = await listDueVisibilityAutorunWorkspaces();
    const workspaceIds = due.map((item) => item.id);

    after(async () => {
      await Promise.allSettled(
        workspaceIds.map(async (workspaceId) => {
          const url = new URL("/api/cron/visibility-autorun/run", origin);
          url.searchParams.set("workspaceId", workspaceId);
          try {
            const response = await fetch(url, {
              method: "POST",
              headers: {
                authorization: `Bearer ${secret}`,
              },
              cache: "no-store",
            });
            const text = await response.text().catch(() => "");
            if (!response.ok) {
              console.error(
                `[visibility-autorun] worker ${workspaceId} failed: ${response.status} ${text.slice(0, 200)}`,
              );
              return;
            }
            console.info(
              `[visibility-autorun] ${workspaceId}: ${text.slice(0, 500)}`,
            );
          } catch (error) {
            const message =
              error instanceof Error
                ? error.message
                : "Autorun fan-out failed.";
            console.error(
              `[visibility-autorun] worker ${workspaceId} error: ${message}`,
            );
          }
        }),
      );
    });

    return Response.json({
      checkedAt: new Date().toISOString(),
      origin,
      dispatched: workspaceIds.length,
      workspaceIds,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Autorun dispatch failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}

/** Prefer production alias so Deployment Protection cannot block workers. */
function resolveAutorunOrigin(request: Request): string {
  const override = process.env.VISIBILITY_AUTORUN_BASE_URL?.trim();
  if (override) return stripTrailingSlash(override);

  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (production) {
    if (production.startsWith("https://") || production.startsWith("http://")) {
      return stripTrailingSlash(production);
    }
    return `https://${production}`;
  }

  return new URL(request.url).origin;
}

function stripTrailingSlash(value: string): string {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}
