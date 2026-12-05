import { connection } from "next/server";
import {
  assertCheckoutAmountUsd,
  createCreditsCheckoutSession,
  parseCheckoutAmountUsd,
  requestOrigin,
} from "@/lib/credits/credits-checkout";
import { rejectIfDemoWorkspace } from "@/lib/demo/demo";
import { withWorkspace } from "@/lib/workspace/workspace";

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

  const amountUsd = parseCheckoutAmountUsd(
    (payload as { amountUsd?: unknown }).amountUsd,
  );
  if (amountUsd == null) {
    return Response.json(
      { error: "Enter a valid credit amount." },
      { status: 400 },
    );
  }

  try {
    assertCheckoutAmountUsd(amountUsd);
    const origin = requestOrigin(request);
    const { url } = await withWorkspace(async ({ workspace }) =>
      createCreditsCheckoutSession({
        workspace,
        amountUsd,
        origin,
      }),
    );
    return Response.json({ url });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not start checkout.";
    const status =
      message.includes("between $") || message.includes("valid credit")
        ? 400
        : message.includes("not configured")
          ? 503
          : 500;
    return Response.json({ error: message }, { status });
  }
}
