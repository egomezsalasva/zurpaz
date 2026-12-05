import {
  canAffordSample,
  estimateSampleChargeUsd,
} from "@/features/shared/schedule/schedule";
import { formatCredit } from "@/lib/cost";
import { readCredits } from "@/lib/credits/credits";
import { readPrompts } from "@/lib/prompts/prompts";

/** Throws if activating one more prompt would exceed the balance for a full sample. */
export async function assertCanAffordAnotherActivePrompt(): Promise<void> {
  const [credits, prompts] = await Promise.all([readCredits(), readPrompts()]);
  const activeCount = prompts.filter((prompt) => prompt.active).length;
  const nextActive = activeCount + 1;
  if (canAffordSample(credits.balanceUsd, nextActive)) return;

  const needed = estimateSampleChargeUsd(nextActive);
  throw new Error(
    `Not enough credit for ${nextActive} active prompts (need ≈${formatCredit(needed)}, have ${formatCredit(credits.balanceUsd)}). Top up or deactivate some prompts.`,
  );
}
