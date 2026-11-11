import { connection } from "next/server";
import { requireCronAuth } from "@/lib/cron-auth";
import { publicRunError } from "@/lib/execute-run";
import { runVisibilityAutorunForWorkspace } from "@/lib/visibility-autorun-job";

/** Manual/single-org trigger (e.g. curl to production domain). */
export const maxDuration = 300;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  await connection();

  const denied = requireCronAuth(request);
  if (denied) return denied;

  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (!workspaceId || !UUID_RE.test(workspaceId)) {
    return Response.json(
      { error: "workspaceId query param is required." },
      { status: 400 },
    );
  }

  try {
    const result = await runVisibilityAutorunForWorkspace(workspaceId);
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: publicRunError(error), workspaceId },
      { status: 500 },
    );
  }
}
