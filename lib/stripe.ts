import Stripe from "stripe";

let cached: Stripe | null = null;

function stripeSecretKey(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("Payments are not configured.");
  }
  return key;
}

export function getStripe(): Stripe {
  if (!cached) {
    cached = new Stripe(stripeSecretKey());
  }
  return cached;
}

export function constructStripeWebhookEvent(
  payload: string | Buffer,
  signature: string,
): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    throw new Error("Payments are not configured.");
  }
  return getStripe().webhooks.constructEvent(payload, signature, secret);
}
