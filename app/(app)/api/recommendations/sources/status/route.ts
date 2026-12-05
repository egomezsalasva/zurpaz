import { connection } from "next/server";
import {
  type OpportunitySourceStatus,
  readOpportunitySourceStatuses,
  setOpportunitySourceStatus,
} from "@/lib/recommendations/sources/opportunity-source-statuses";

export async function GET() {
  await connection();
  const statuses = await readOpportunitySourceStatuses();
  return Response.json({ statuses });
}

export async function PATCH(request: Request) {
  await connection();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }
  const record = body as Record<string, unknown>;
  if (typeof record.host !== "string" || !record.host.trim()) {
    return Response.json({ error: "Provide a host." }, { status: 400 });
  }
  const status = record.status;
  if (status !== "done" && status !== "closed") {
    return Response.json(
      { error: "Status must be done or closed." },
      { status: 400 },
    );
  }

  try {
    const statuses = await setOpportunitySourceStatus(
      record.host,
      status as OpportunitySourceStatus,
    );
    return Response.json({ statuses });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not update source status.";
    return Response.json({ error: message }, { status: 400 });
  }
}
