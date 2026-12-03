import { eq } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import { getDb } from "@/lib/db";
import { workspaces, type Workspace } from "@/lib/db/schema";
import { getStripe } from "@/lib/stripe";

const MIN_CREDIT_USD = 1;
const MAX_CREDIT_USD = 10_000;

export function parseCheckoutAmountUsd(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return roundUsd(value);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return roundUsd(parsed);
  }
  return null;
}

export function assertCheckoutAmountUsd(amountUsd: number): number {
  const amount = roundUsd(amountUsd);
  if (amount < MIN_CREDIT_USD || amount > MAX_CREDIT_USD) {
    throw new Error(
      `Enter an amount between $${MIN_CREDIT_USD} and $${MAX_CREDIT_USD}.`,
    );
  }
  return amount;
}

async function ensureStripeCustomer(workspace: Workspace): Promise<string> {
  if (workspace.stripeCustomerId) return workspace.stripeCustomerId;

  const stripe = getStripe();
  const customer = await stripe.customers.create({
    metadata: {
      workspace_id: workspace.id,
      clerk_org_id: workspace.clerkOrgId,
    },
    name: workspace.name ?? undefined,
  });

  const db = getDb();
  await db
    .update(workspaces)
    .set({ stripeCustomerId: customer.id })
    .where(eq(workspaces.id, workspace.id));

  return customer.id;
}

export async function createCreditsCheckoutSession(input: {
  workspace: Workspace;
  amountUsd: number;
  origin: string;
}): Promise<{ url: string }> {
  const amount = assertCheckoutAmountUsd(input.amountUsd);
  const origin = input.origin.replace(/\/$/, "");
  const customerId = await ensureStripeCustomer(input.workspace);
  const stripe = getStripe();
  const amountCents = Math.round(amount * 100);

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer: customerId,
    // Account credit top-ups don't need Stripe Managed Payments (tax MoR).
    managed_payments: { enabled: false },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: amountCents,
          product_data: {
            name: "Zurpaz credits",
            description: `$${amount.toFixed(2)} account credit`,
          },
        },
      },
    ],
    success_url: `${origin}/dashboard/visibility?credits=success`,
    cancel_url: `${origin}/dashboard/visibility?credits=cancel`,
    metadata: {
      workspace_id: input.workspace.id,
      clerk_org_id: input.workspace.clerkOrgId,
      credit_usd: amount.toFixed(2),
    },
    payment_intent_data: {
      metadata: {
        workspace_id: input.workspace.id,
        clerk_org_id: input.workspace.clerkOrgId,
        credit_usd: amount.toFixed(2),
      },
    },
  });

  if (!session.url) {
    throw new Error("Could not start checkout.");
  }
  return { url: session.url };
}

export function requestOrigin(request: Request): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");

  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "http";
  if (!host) {
    throw new Error("Could not determine app URL.");
  }
  return `${proto}://${host}`;
}
