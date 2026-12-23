import { describe, expect, it } from "vitest";
import { chargeUsd } from "@/lib/cost";
import {
  computeSpendableBudget,
  isInsufficientCreditsError,
} from "@/lib/credits/credit-spendable";
import { signTrialGrant } from "@/lib/credits/trial-credit-signature";

const secret = "test-trial-secret";
const workspaceId = "ws_1";
const clerkOrgId = "org_1";

function signedTrial(amountUsd: number) {
  return {
    entryType: "trial" as const,
    amountUsd: String(amountUsd),
    stripeVerifiedAt: null,
    grantSignature: signTrialGrant({
      workspaceId,
      clerkOrgId,
      amountUsd,
      secret,
    }),
    workspaceId,
    clerkOrgId,
  };
}

describe("computeSpendableBudget", () => {
  it("counts verified purchases and signed trials minus the larger of debits or run charges", () => {
    const budget = computeSpendableBudget({
      cacheBalanceUsd: 100,
      workspaceId,
      clerkOrgId,
      trialSecret: secret,
      ledgerRows: [
        {
          entryType: "purchase",
          amountUsd: "2",
          stripeVerifiedAt: new Date("2026-12-03T00:00:00Z"),
        },
        signedTrial(5),
        { entryType: "debit", amountUsd: "1", stripeVerifiedAt: null },
      ],
      runRows: [{ costUsd: "0.5", feeUsd: "0.15" }],
    });

    expect(budget.verifiedPurchasesUsd).toBe(2);
    expect(budget.trialUsd).toBe(5);
    expect(budget.debitUsd).toBe(1);
    expect(budget.runChargeUsd).toBe(0.65);
    expect(budget.spentUsd).toBe(1);
    expect(budget.spendableUsd).toBe(6);
    expect(budget.cacheBalanceUsd).toBe(100);
  });

  it("ignores unverified purchases and unsigned trials", () => {
    const budget = computeSpendableBudget({
      cacheBalanceUsd: 50,
      workspaceId,
      clerkOrgId,
      trialSecret: secret,
      ledgerRows: [
        { entryType: "purchase", amountUsd: "20", stripeVerifiedAt: null },
        {
          entryType: "trial",
          amountUsd: "5",
          stripeVerifiedAt: null,
          grantSignature: null,
        },
      ],
      runRows: [],
    });

    expect(budget.verifiedPurchasesUsd).toBe(0);
    expect(budget.trialUsd).toBe(0);
    expect(budget.spendableUsd).toBe(0);
  });

  it("uses run charges when they exceed ledger debits", () => {
    const provider = 1;
    const budget = computeSpendableBudget({
      cacheBalanceUsd: 10,
      workspaceId,
      clerkOrgId,
      trialSecret: secret,
      ledgerRows: [
        signedTrial(5),
        { entryType: "debit", amountUsd: "0.1", stripeVerifiedAt: null },
      ],
      runRows: [{ costUsd: provider, feeUsd: null }],
    });

    expect(budget.runChargeUsd).toBe(chargeUsd(provider));
    expect(budget.spentUsd).toBe(chargeUsd(provider));
    expect(budget.spendableUsd).toBe(Math.max(0, 5 - chargeUsd(provider)));
  });

  it("counts duplicate trial grant signatures only once", () => {
    const trial = signedTrial(10);
    const budget = computeSpendableBudget({
      cacheBalanceUsd: 50,
      workspaceId,
      clerkOrgId,
      trialSecret: secret,
      ledgerRows: [trial, trial, trial],
      runRows: [],
    });

    expect(budget.trialUsd).toBe(10);
    expect(budget.spendableUsd).toBe(10);
  });

  it("ignores run charges from before the first verified grant", () => {
    const trialAt = new Date("2026-12-13T14:44:41Z");
    const budget = computeSpendableBudget({
      cacheBalanceUsd: 0,
      workspaceId,
      clerkOrgId,
      trialSecret: secret,
      ledgerRows: [
        { ...signedTrial(10), createdAt: trialAt },
        {
          entryType: "debit",
          amountUsd: "2.87",
          stripeVerifiedAt: null,
          createdAt: new Date("2026-12-13T16:07:46Z"),
        },
      ],
      runRows: [
        {
          costUsd: "20",
          feeUsd: "6",
          createdAt: new Date("2026-12-01T00:00:00Z"),
        },
        {
          costUsd: "2.207692",
          feeUsd: "0.662308",
          createdAt: new Date("2026-12-13T16:07:46Z"),
        },
      ],
    });

    expect(budget.trialUsd).toBe(10);
    expect(budget.debitUsd).toBe(2.87);
    expect(budget.runChargeUsd).toBe(2.87);
    expect(budget.spendableUsd).toBe(7.13);
  });

  it("still counts post-grant run charges that exceed ledger debits", () => {
    const budget = computeSpendableBudget({
      cacheBalanceUsd: 10,
      workspaceId,
      clerkOrgId,
      trialSecret: secret,
      ledgerRows: [
        { ...signedTrial(10), createdAt: new Date("2026-12-13T14:44:41Z") },
      ],
      runRows: [
        {
          costUsd: "1",
          feeUsd: "0.3",
          createdAt: new Date("2026-12-13T16:00:00Z"),
        },
      ],
    });

    expect(budget.runChargeUsd).toBe(1.3);
    expect(budget.spentUsd).toBe(1.3);
    expect(budget.spendableUsd).toBe(8.7);
  });
});

describe("isInsufficientCreditsError", () => {
  it("detects insufficient credit errors", () => {
    expect(
      isInsufficientCreditsError(
        new Error("Insufficient credits (balance=0, debit=1)."),
      ),
    ).toBe(true);
    expect(isInsufficientCreditsError(new Error("nope"))).toBe(false);
    expect(isInsufficientCreditsError("Insufficient credits")).toBe(false);
  });
});
