import { connection } from "next/server";
import { getGitlabIssue } from "@/lib/gitlab";
import type {
  OverallRecommendationBoard,
  TaskStatus,
} from "@/lib/overall-recommendation-fields";
import { readOverallBoard } from "@/lib/overall-recommendations";
import { updateOverallTaskStatus } from "@/lib/overall-recommendations";

/** Pull GitLab issue state into local task status for linked tasks. */
export async function syncOverallTasksFromGitlab(): Promise<OverallRecommendationBoard | null> {
  await connection();
  const board = await readOverallBoard();
  if (!board) return null;

  const linked = board.tasks.filter((task) => task.gitlab);
  if (linked.length === 0) return board;

  let nextBoard = board;
  for (const task of linked) {
    const link = task.gitlab;
    if (!link) continue;
    const issue = await getGitlabIssue({
      projectId: link.projectId,
      issueIid: link.issueIid,
    });
    if (!issue) continue;
    const nextStatus = statusFromGitlabIssue(issue.state, issue.labels);
    if (nextStatus === task.status) continue;
    nextBoard = await updateOverallTaskStatus({
      id: task.id,
      status: nextStatus,
    });
  }

  return nextBoard;
}

function statusFromGitlabIssue(
  state: "opened" | "closed",
  labels: string[],
): TaskStatus {
  if (state === "opened") return "open";
  const hasDone = labels.some((label) => label.trim().toLowerCase() === "done");
  return hasDone ? "done" : "closed";
}
