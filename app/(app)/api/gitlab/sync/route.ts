import { connection } from "next/server";
import { syncOverallTasksFromGitlab } from "@/lib/gitlab-sync";

export async function POST() {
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
    const message =
      error instanceof Error ? error.message : "Could not sync GitLab issues.";
    return Response.json({ error: message }, { status: 400 });
  }
}
