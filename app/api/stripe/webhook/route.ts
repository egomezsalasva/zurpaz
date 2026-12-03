import { connection } from "next/server";
import type Stripe from "stripe";
import { applyCheckoutSessionPurchase } from "@/lib/credits-purchase";
import { constructStripeWebhookEvent } from "@/lib/stripe";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await connection();

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return new Response("Missing stripe-signature", { status: 400 });
  }

  const payload = await request.text();
  let event: Stripe.Event;
  try {
    event = constructStripeWebhookEvent(payload, signature);
  } catch (error) {
    console.error("stripe webhook signature failed", error);
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const result = await applyCheckoutSessionPurchase(session);
      if (!result.applied && result.reason === "missing_metadata") {
        console.error("stripe checkout missing workspace metadata", session.id);
      }
    }
    return new Response(null, { status: 200 });
  } catch (error) {
    console.error("stripe webhook handler failed", error);
    return new Response("Webhook handler failed", { status: 500 });
  }
}
