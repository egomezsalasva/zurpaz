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
    console.error("GitLab sync failed:", error);
    return Response.json(
      { error: "Could not sync GitLab issues." },
      { status: 400 },
    );
  }
}
