import { connection } from "next/server";
import { readBrand } from "@/lib/brand";
import { generateOverallPlan } from "@/lib/overall-recommendations";
import { readPrompts } from "@/lib/prompts";
import { readRuns } from "@/lib/runs";

export const maxDuration = 120;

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
