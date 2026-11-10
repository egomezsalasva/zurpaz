import { connection } from "next/server";
import {
  extractPotentialCompetitors,
  normalizeAnswer,
  normalizeKnownNames,
} from "@/lib/potential-competitors";

export const maxDuration = 60;

export async function POST(request: Request) {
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
  const answer = normalizeAnswer(record.answer);
  const knownNames = normalizeKnownNames(record.knownNames);
  if (!answer || !knownNames) {
    return Response.json(
      { error: "Provide an answer and a knownNames array." },
      { status: 400 },
    );
  }

  try {
    const names = await extractPotentialCompetitors({ answer, knownNames });
    return Response.json({ names });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Potential competitor extract failed.";
    return Response.json({ error: message.slice(0, 400) }, { status: 500 });
  }
}
