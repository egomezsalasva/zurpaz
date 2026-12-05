import { createHmac, timingSafeEqual } from "node:crypto";
import { roundUsd } from "@/lib/cost";

const SECRET_ENV = "TRIAL_CREDIT_SECRET";

export function getTrialCreditSecret(): string | null {
  const value = process.env[SECRET_ENV]?.trim();
  return value ? value : null;
}

export function requireTrialCreditSecret(): string {
  const secret = getTrialCreditSecret();
  if (!secret) {
    throw new Error(`${SECRET_ENV} is not configured.`);
  }
  return secret;
}

export function trialGrantPayload(input: {
  workspaceId: string;
  clerkOrgId: string;
  amountUsd: number;
}): string {
  const amount = roundUsd(input.amountUsd).toFixed(6);
  return `v1|trial|${input.workspaceId}|${input.clerkOrgId}|${amount}`;
}

export function signTrialGrant(input: {
  workspaceId: string;
  clerkOrgId: string;
  amountUsd: number;
  secret?: string;
}): string {
  const secret = input.secret ?? requireTrialCreditSecret();
  return createHmac("sha256", secret)
    .update(trialGrantPayload(input))
    .digest("hex");
}

export function verifyTrialGrantSignature(input: {
  workspaceId: string;
  clerkOrgId: string;
  amountUsd: number;
  signature: string | null | undefined;
  secret?: string | null;
}): boolean {
  if (!input.signature) return false;
  const secret =
    input.secret === undefined ? getTrialCreditSecret() : input.secret;
  if (!secret) return false;

  const expected = signTrialGrant({
    workspaceId: input.workspaceId,
    clerkOrgId: input.clerkOrgId,
    amountUsd: input.amountUsd,
    secret,
  });
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(input.signature, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
