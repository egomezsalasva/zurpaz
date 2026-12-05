import { connection } from "next/server";
import { readBrand } from "@/lib/brand/brand";
import { allCompetitorAliases, brandAliases } from "@/lib/brand/brand-fields";
import { rejectIfDemoWorkspace } from "@/lib/demo/demo";
import { isQuotaOrBillingMessage } from "@/lib/rate-limit";
import {
  extractPotentialCompetitors,
  isPotentialCompetitorsPaymentError,
  knownNamesKey,
  normalizeAnswer,
} from "@/lib/runs/potential-competitors";
import { readWorkspaceRun, saveRunPotentialCompetitors } from "@/lib/runs/runs";

export const maxDuration = 60;

export async function POST(request: Request) {
  await connection();

  const demoBlocked = await rejectIfDemoWorkspace();
  if (demoBlocked) return demoBlocked;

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
  if (typeof record.runId !== "string" || record.runId.trim().length === 0) {
    return Response.json({ error: "Provide a runId." }, { status: 400 });
  }

  const run = await readWorkspaceRun(record.runId.trim());
  if (!run || run.status !== "ok") {
    return Response.json({ error: "That run was not found." }, { status: 404 });
  }

  const answer = normalizeAnswer(run.answer);
  if (!answer) {
    return Response.json(
      { error: "That run has no answer to scan." },
      { status: 400 },
    );
  }

  const brand = await readBrand();
  const knownNames = [...brandAliases(brand), ...allCompetitorAliases(brand)];
  const knownKey = knownNamesKey(knownNames);

  if (
    run.potentialCompetitors &&
    run.potentialCompetitors.knownKey === knownKey
  ) {
    return Response.json({ names: run.potentialCompetitors.names });
  }

  try {
    const names = await extractPotentialCompetitors({ answer, knownNames });
    const saved = await saveRunPotentialCompetitors(run.id, {
      names,
      knownKey,
    });
    return Response.json({ names: saved.names });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Potential competitor extract failed.";
    if (
      isPotentialCompetitorsPaymentError(error) ||
      isQuotaOrBillingMessage(message)
    ) {
      return Response.json(
        { error: message.slice(0, 400), code: "payment_required" },
        { status: 402 },
      );
    }
    return Response.json({ error: message.slice(0, 400) }, { status: 500 });
  }
}
