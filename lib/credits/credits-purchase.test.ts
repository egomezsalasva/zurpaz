import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import {
  inspectCheckoutSessionPurchase,
  parseCreditUsd,
  paymentIntentIdFromSession,
} from "@/lib/credits/credits-purchase";

function session(
  overrides: Partial<{
    id: string;
    mode: string;
    payment_status: string;
    metadata: Record<string, string>;
    amount_total: number | null;
    payment_intent: string | { id: string } | null;
  }> = {},
) {
  return {
    id: "cs_test_1",
    mode: "payment",
    payment_status: "paid",
    metadata: {
      workspace_id: "ws_1",
      clerk_org_id: "org_1",
      credit_usd: "2.00",
    },
    amount_total: 200,
    payment_intent: "pi_test_1",
    ...overrides,
  } as Parameters<typeof inspectCheckoutSessionPurchase>[0];
}

describe("parseCreditUsd", () => {
  it("parses positive amounts", () => {
    expect(parseCreditUsd(2)).toBe(2);
    expect(parseCreditUsd("2.00")).toBe(2);
  });

  it("rejects invalid amounts", () => {
    expect(parseCreditUsd(0)).toBeNull();
    expect(parseCreditUsd("nope")).toBeNull();
  });
});

describe("paymentIntentIdFromSession", () => {
  it("reads string or expanded payment intent ids", () => {
    expect(paymentIntentIdFromSession({ payment_intent: "pi_1" })).toBe("pi_1");
    expect(
      paymentIntentIdFromSession({
        payment_intent: { id: "pi_2" } as Stripe.PaymentIntent,
      }),
    ).toBe("pi_2");
    expect(paymentIntentIdFromSession({ payment_intent: null })).toBeNull();
  });
});

describe("inspectCheckoutSessionPurchase", () => {
  it("accepts a paid payment session with metadata", () => {
    expect(inspectCheckoutSessionPurchase(session())).toEqual({
      ok: true,
      workspaceId: "ws_1",
      clerkOrgId: "org_1",
      amountUsd: 2,
      paymentIntentId: "pi_test_1",
      sessionId: "cs_test_1",
    });
  });

  it("falls back to amount_total when credit_usd is missing", () => {
    const result = inspectCheckoutSessionPurchase(
      session({
        metadata: {
          workspace_id: "ws_1",
          clerk_org_id: "org_1",
        },
        amount_total: 350,
      }),
    );
    expect(result).toMatchObject({ ok: true, amountUsd: 3.5 });
  });

  it("skips non-payment or unpaid sessions", () => {
    expect(
      inspectCheckoutSessionPurchase(session({ mode: "subscription" })),
    ).toEqual({ ok: false, reason: "ignored_mode" });
    expect(
      inspectCheckoutSessionPurchase(session({ payment_status: "unpaid" })),
    ).toEqual({ ok: false, reason: "not_paid" });
  });

  it("requires workspace metadata and an amount", () => {
    expect(
      inspectCheckoutSessionPurchase(
        session({ metadata: { credit_usd: "2" } }),
      ),
    ).toEqual({ ok: false, reason: "missing_metadata" });
    expect(
      inspectCheckoutSessionPurchase(
        session({
          metadata: {
            workspace_id: "ws_1",
            clerk_org_id: "org_1",
          },
          amount_total: null,
        }),
      ),
    ).toEqual({ ok: false, reason: "missing_amount" });
  });
});
