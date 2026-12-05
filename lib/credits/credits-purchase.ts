import { eq, sql } from "drizzle-orm";
import type Stripe from "stripe";
import { roundUsd } from "@/lib/cost";
import { getAdminDb } from "@/lib/db/admin";
import { creditLedger, workspaces } from "@/lib/db/schema";

export function parseCreditUsd(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return roundUsd(value);
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return roundUsd(parsed);
  }
  return null;
}

export function paymentIntentIdFromSession(
  session: Pick<Stripe.Checkout.Session, "payment_intent">,
): string | null {
  if (typeof session.payment_intent === "string") return session.payment_intent;
  if (session.payment_intent && typeof session.payment_intent === "object") {
    return session.payment_intent.id;
  }
  return null;
}

export type CheckoutPurchaseReady = {
  ok: true;
  workspaceId: string;
  clerkOrgId: string;
  amountUsd: number;
  paymentIntentId: string | null;
  sessionId: string;
};

export type CheckoutPurchaseSkip = {
  ok: false;
  reason: "ignored_mode" | "not_paid" | "missing_metadata" | "missing_amount";
};

/** Validate a Checkout session before DB grant (no I/O). */
export function inspectCheckoutSessionPurchase(
  session: Pick<
    Stripe.Checkout.Session,
    | "id"
    | "mode"
    | "payment_status"
    | "metadata"
    | "amount_total"
    | "payment_intent"
  >,
): CheckoutPurchaseReady | CheckoutPurchaseSkip {
  if (session.mode !== "payment") {
    return { ok: false, reason: "ignored_mode" };
  }
  if (session.payment_status !== "paid") {
    return { ok: false, reason: "not_paid" };
  }

  const workspaceId = session.metadata?.workspace_id?.trim();
  const clerkOrgId = session.metadata?.clerk_org_id?.trim();
  if (!workspaceId || !clerkOrgId) {
    return { ok: false, reason: "missing_metadata" };
  }

  const fromMeta = parseCreditUsd(session.metadata?.credit_usd);
  const fromTotal =
    typeof session.amount_total === "number" && session.amount_total > 0
      ? roundUsd(session.amount_total / 100)
      : null;
  const amountUsd = fromMeta ?? fromTotal;
  if (amountUsd == null) {
    return { ok: false, reason: "missing_amount" };
  }

  return {
    ok: true,
    workspaceId,
    clerkOrgId,
    amountUsd,
    paymentIntentId: paymentIntentIdFromSession(session),
    sessionId: session.id,
  };
}

/** Apply a paid Checkout session. Idempotent on Stripe payment / session ids. */
export async function applyCheckoutSessionPurchase(
  session: Stripe.Checkout.Session,
): Promise<{ applied: boolean; reason?: string }> {
  const inspected = inspectCheckoutSessionPurchase(session);
  if (!inspected.ok) {
    return { applied: false, reason: inspected.reason };
  }

  const {
    workspaceId,
    clerkOrgId,
    amountUsd: amount,
    paymentIntentId,
    sessionId,
  } = inspected;
  const verifiedAt = new Date();
  const amountSql = amount.toFixed(6);
  const db = getAdminDb();

  const existing = await db
    .select({
      id: workspaces.id,
      clerkOrgId: workspaces.clerkOrgId,
      startingBalanceUsd: workspaces.startingBalanceUsd,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const workspace = existing[0];
  if (!workspace || workspace.clerkOrgId !== clerkOrgId) {
    return { applied: false, reason: "workspace_mismatch" };
  }

  try {
    await db.insert(creditLedger).values({
      workspaceId,
      clerkOrgId,
      entryType: "purchase",
      amountUsd: amountSql,
      stripeCheckoutSessionId: sessionId,
      stripePaymentIntentId: paymentIntentId,
      stripeVerifiedAt: verifiedAt,
      createdBy: "system",
    });
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    const cause =
      error && typeof error === "object" && "cause" in error
        ? (error as { cause?: { code?: unknown } }).cause
        : undefined;
    const causeCode = cause?.code != null ? String(cause.code) : "";
    const message = error instanceof Error ? error.message : String(error);
    if (
      code === "23505" ||
      causeCode === "23505" ||
      /duplicate key|unique constraint/i.test(message)
    ) {
      return { applied: false, reason: "already_applied" };
    }
    throw error;
  }

  const starting = roundUsd(Number(workspace.startingBalanceUsd));
  await db
    .update(workspaces)
    .set({
      creditsBalanceUsd: sql`${workspaces.creditsBalanceUsd} + ${amountSql}::numeric`,
      ...(starting > 0 ? {} : { startingBalanceUsd: amountSql }),
    })
    .where(eq(workspaces.id, workspaceId));

  return { applied: true };
}
