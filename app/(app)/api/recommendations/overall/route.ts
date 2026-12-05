import { connection } from "next/server";
import { readBrand } from "@/lib/brand/brand";
import { rejectIfDemoWorkspace } from "@/lib/demo/demo";
import { readPrompts } from "@/lib/prompts/prompts";
import type { TaskStatus } from "@/lib/recommendations/overall-recommendation-fields";
import {
  generateOverallPlan,
  reviseOverallStrategy,
  unlinkOverallTaskGitlab,
  updateOverallTaskContent,
  updateOverallTaskStatus,
} from "@/lib/recommendations/overall-recommendations";
import { readRuns } from "@/lib/runs/runs";

export const maxDuration = 300;

export async function POST(request: Request) {
  await connection();

  const demoBlocked = await rejectIfDemoWorkspace();
  if (demoBlocked) return demoBlocked;

  let sampleId: string | undefined;
  let mode: "expand" | "strategy" = "expand";
  try {
    const payload: unknown = await request.json();
    if (typeof payload === "object" && payload !== null) {
      const record = payload as Record<string, unknown>;
      if (typeof record.sampleId === "string" && record.sampleId.trim()) {
        sampleId = record.sampleId.trim();
      }
      if (record.mode === "strategy" || record.mode === "expand") {
        mode = record.mode;
      }
    }
  } catch {
    // Empty body is fine — use the best sample.
  }

  try {
    const [brand, prompts, runs] = await Promise.all([
      readBrand(),
      readPrompts(),
      readRuns(),
    ]);
    const plan = await generateOverallPlan({
      brand,
      prompts,
      runs,
      sampleId,
      mode,
    });
    return Response.json(plan);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not generate recommendations.";
    return Response.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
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

  if (typeof record.prompt === "string") {
    const demoBlocked = await rejectIfDemoWorkspace();
    if (demoBlocked) return demoBlocked;
    try {
      const board = await reviseOverallStrategy({ prompt: record.prompt });
      return Response.json(board);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not revise the strategy.";
      return Response.json({ error: message }, { status: 400 });
    }
  }

  const id = typeof record.id === "string" ? record.id.trim() : "";
  if (!id) {
    return Response.json(
      {
        error:
          "Provide a strategy prompt, or a task id with status or content fields.",
      },
      { status: 400 },
    );
  }

  if (record.unlinkGitlab === true) {
    try {
      const board = await unlinkOverallTaskGitlab({ id });
      return Response.json(board);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not unlink the GitLab issue.";
      return Response.json({ error: message }, { status: 400 });
    }
  }

  const hasContent =
    typeof record.title === "string" ||
    typeof record.why === "string" ||
    typeof record.action === "string";
  if (hasContent) {
    if (
      typeof record.title !== "string" ||
      typeof record.why !== "string" ||
      typeof record.action !== "string"
    ) {
      return Response.json(
        { error: "Provide title, why, and action to edit a task." },
        { status: 400 },
      );
    }
    try {
      const board = await updateOverallTaskContent({
        id,
        title: record.title,
        why: record.why,
        action: record.action,
      });
      return Response.json(board);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not update the task.";
      return Response.json({ error: message }, { status: 400 });
    }
  }

  const status = record.status;
  if (status !== "open" && status !== "done" && status !== "closed") {
    return Response.json(
      {
        error:
          "Provide a strategy prompt, or a task id and status (open, done, or closed).",
      },
      { status: 400 },
    );
  }

  try {
    const board = await updateOverallTaskStatus({
      id,
      status: status as TaskStatus,
    });
    return Response.json(board);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update the task.";
    return Response.json({ error: message }, { status: 400 });
  }
}
