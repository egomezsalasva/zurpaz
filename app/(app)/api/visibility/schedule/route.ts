import { connection } from "next/server";
import { isScheduleCadence } from "@/lib/visibility/visibility-autorun";
import {
  readVisibilitySchedule,
  updateVisibilitySchedule,
} from "@/lib/visibility/visibility-schedule";

export async function GET() {
  await connection();
  try {
    const schedule = await readVisibilitySchedule();
    return Response.json(schedule);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load schedule.";
    return Response.json({ error: message }, { status: 500 });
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
  const cadence = (payload as { cadence?: unknown }).cadence;
  if (!isScheduleCadence(cadence)) {
    return Response.json(
      { error: "Choose daily, weekly, or biweekly." },
      { status: 400 },
    );
  }

  try {
    const schedule = await updateVisibilitySchedule(cadence);
    return Response.json(schedule);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save schedule.";
    return Response.json({ error: message }, { status: 500 });
  }
}
