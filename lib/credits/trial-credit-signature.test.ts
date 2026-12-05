import { describe, expect, it } from "vitest";
import {
  signTrialGrant,
  trialGrantPayload,
  verifyTrialGrantSignature,
} from "@/lib/credits/trial-credit-signature";

const secret = "test-trial-secret";

describe("trialGrantPayload", () => {
  it("includes versioned workspace org and amount", () => {
    expect(
      trialGrantPayload({
        workspaceId: "ws_1",
        clerkOrgId: "org_1",
        amountUsd: 5,
      }),
    ).toBe("v1|trial|ws_1|org_1|5.000000");
  });
});

describe("signTrialGrant / verifyTrialGrantSignature", () => {
  it("verifies a matching signature", () => {
    const signature = signTrialGrant({
      workspaceId: "ws_1",
      clerkOrgId: "org_1",
      amountUsd: 5,
      secret,
    });
    expect(
      verifyTrialGrantSignature({
        workspaceId: "ws_1",
        clerkOrgId: "org_1",
        amountUsd: 5,
        signature,
        secret,
      }),
    ).toBe(true);
  });

  it("rejects missing forged or mismatched signatures", () => {
    expect(
      verifyTrialGrantSignature({
        workspaceId: "ws_1",
        clerkOrgId: "org_1",
        amountUsd: 5,
        signature: null,
        secret,
      }),
    ).toBe(false);
    expect(
      verifyTrialGrantSignature({
        workspaceId: "ws_1",
        clerkOrgId: "org_1",
        amountUsd: 5,
        signature: "deadbeef",
        secret,
      }),
    ).toBe(false);
    expect(
      verifyTrialGrantSignature({
        workspaceId: "ws_1",
        clerkOrgId: "org_1",
        amountUsd: 5,
        signature: signTrialGrant({
          workspaceId: "ws_1",
          clerkOrgId: "org_1",
          amountUsd: 5,
          secret,
        }),
        secret: "other-secret",
      }),
    ).toBe(false);
  });

  it("fails closed when secret is missing", () => {
    expect(
      verifyTrialGrantSignature({
        workspaceId: "ws_1",
        clerkOrgId: "org_1",
        amountUsd: 5,
        signature: "anything",
        secret: null,
      }),
    ).toBe(false);
  });
});
