import { connection } from "next/server";
import { readBrand } from "@/lib/brand";
import type { TaskStatus } from "@/lib/overall-recommendation-fields";
import {
  generateOverallPlan,
  updateOverallTaskStatus,
} from "@/lib/overall-recommendations";
import { readPrompts } from "@/lib/prompts";
import { readRuns } from "@/lib/runs";

export const maxDuration = 300;

export async function POST(request: Request) {
  await connection();

  let sampleId: string | undefined;
  try {
    const payload: unknown = await request.json();
    if (typeof payload === "object" && payload !== null) {
      const record = payload as Record<string, unknown>;
      if (typeof record.sampleId === "string" && record.sampleId.trim()) {
        sampleId = record.sampleId.trim();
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
  const id = typeof record.id === "string" ? record.id.trim() : "";
  const status = record.status;
  if (!id || (status !== "open" && status !== "done" && status !== "closed")) {
    return Response.json(
      { error: "Provide a task id and status (open, done, or closed)." },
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
