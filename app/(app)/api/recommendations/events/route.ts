import { connection } from "next/server";
import {
  createRecommendationEvent,
  deleteRecommendationEvent,
  readRecommendationEvents,
  updateRecommendationEvent,
} from "@/lib/recommendations/events/recommendation-events";

export async function GET() {
  await connection();
  try {
    const events = await readRecommendationEvents();
    return Response.json({ events });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load events.";
    return Response.json({ error: message }, { status: 400 });
  }
}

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
  try {
    const event = await createRecommendationEvent({
      title: typeof record.title === "string" ? record.title : "",
      note: typeof record.note === "string" ? record.note : "",
      occurredAt:
        typeof record.occurredAt === "string" ? record.occurredAt : "",
      promptIds: readPromptIds(record.promptIds),
    });
    return Response.json({ event });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create the event.";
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
  if (!id) {
    return Response.json({ error: "Provide an event id." }, { status: 400 });
  }
  try {
    const event = await updateRecommendationEvent({
      id,
      title: typeof record.title === "string" ? record.title : "",
      note: typeof record.note === "string" ? record.note : "",
      occurredAt:
        typeof record.occurredAt === "string" ? record.occurredAt : "",
      promptIds: readPromptIds(record.promptIds),
    });
    return Response.json({ event });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update the event.";
    return Response.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  await connection();
  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return Response.json({ error: "Provide an event id." }, { status: 400 });
  }
  try {
    await deleteRecommendationEvent(id);
    return Response.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not delete the event.";
    return Response.json({ error: message }, { status: 400 });
  }
}

function readPromptIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}
