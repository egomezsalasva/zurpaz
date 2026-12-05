import { connection } from "next/server";
import { getGitlabIssue } from "@/lib/gitlab/gitlab";
import type {
  OverallRecommendationBoard,
  TaskStatus,
} from "@/lib/recommendations/overall-recommendation-fields";
import {
  readOverallBoard,
  unlinkOverallTaskGitlab,
  updateOverallTaskStatus,
} from "@/lib/recommendations/overall-recommendations";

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
    const lookup = await getGitlabIssue({
      projectId: link.projectId,
      issueIid: link.issueIid,
    });
    if (lookup.kind === "error") continue;
    if (lookup.kind === "missing") {
      nextBoard = await unlinkOverallTaskGitlab({ id: task.id });
      continue;
    }
    const nextStatus = statusFromGitlabIssue(
      lookup.issue.state,
      lookup.issue.labels,
    );
    if (nextStatus === task.status) continue;
    nextBoard = await updateOverallTaskStatus({
      id: task.id,
      status: nextStatus,
      source: "gitlab",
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
