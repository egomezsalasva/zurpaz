import { connection } from "next/server";
import {
  GITLAB_ENABLED,
  gitlabDisabledResponse,
} from "@/lib/gitlab/gitlab-feature";
import { syncOverallTasksFromGitlab } from "@/lib/gitlab/gitlab-sync";

export async function POST() {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();
  await connection();
  try {
    const board = await syncOverallTasksFromGitlab();
    const linked =
      board?.tasks
        .filter((task) => task.gitlab)
        .map((task) => ({
          id: task.id,
          status: task.status,
          issueIid: task.gitlab?.issueIid,
        })) ?? [];
    return Response.json({ board, linked });
  } catch (error) {
    console.error("GitLab sync failed:", error);
    return Response.json(
      { error: "Could not sync GitLab issues." },
      { status: 400 },
    );
  }
}
