import { connection } from "next/server";
import { createGitlabIssue } from "@/lib/gitlab/gitlab";
import {
  GITLAB_ENABLED,
  gitlabDisabledResponse,
} from "@/lib/gitlab/gitlab-feature";
import {
  linkOverallTaskGitlab,
  readOverallBoard,
} from "@/lib/recommendations/overall-recommendations";

export async function POST(request: Request) {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();
  await connection();

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  if (typeof payload !== "object" || payload === null) {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const record = payload as Record<string, unknown>;
  const taskId = typeof record.taskId === "string" ? record.taskId.trim() : "";
  const projectId =
    typeof record.projectId === "number" && Number.isInteger(record.projectId)
      ? record.projectId
      : null;

  if (!taskId || projectId === null) {
    return Response.json(
      { error: "Provide taskId and projectId." },
      { status: 400 },
    );
  }

  try {
    const board = await readOverallBoard();
    if (!board) {
      return Response.json(
        { error: "Generate an action plan first." },
        { status: 400 },
      );
    }

    const task = board.tasks.find((item) => item.id === taskId);
    if (!task) {
      return Response.json(
        { error: "That task was not found." },
        { status: 400 },
      );
    }
    if (task.gitlab) {
      return Response.json(
        { error: "This task already has a GitLab issue.", board },
        { status: 400 },
      );
    }

    const description = `## Why?\n\n${task.why}\n\n## Task\n\n${task.action}`;
    const issue = await createGitlabIssue({
      projectId,
      title: task.title,
      description,
    });

    const nextBoard = await linkOverallTaskGitlab({
      id: taskId,
      gitlab: issue,
    });

    return Response.json({ board: nextBoard, issue });
  } catch (error) {
    console.error("GitLab create issue failed:", error);
    return Response.json(
      { error: "Could not create GitLab issue." },
      { status: 400 },
    );
  }
}
