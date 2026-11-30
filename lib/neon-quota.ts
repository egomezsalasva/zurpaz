/** Neon free/plan caps (transfer, compute) — not LLM or workspace credits. */
const NEON_QUOTA_RE =
  /exceeded the quota|upgrade your plan to increase limits/i;

function chainText(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let i = 0; i < 6 && current != null; i += 1) {
    if (current instanceof Error) {
      parts.push(current.message);
      current = current.cause;
      continue;
    }
    break;
  }
  return parts.join("\n");
}

/** Relabel Neon plan-quota failures; other errors pass through. */
export function rethrowNeonQuota(error: unknown): never {
  if (error instanceof Error && error.message.startsWith("Neon:")) {
    throw error;
  }
  if (NEON_QUOTA_RE.test(chainText(error))) {
    throw new Error(
      "Neon: project quota exceeded (DB unavailable until reset or upgrade).",
      { cause: error },
    );
  }
  throw error;
}
