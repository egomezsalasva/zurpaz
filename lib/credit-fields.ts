export type Credits = {
  balanceUsd: number;
  startingBalanceUsd: number;
};

/** New workspaces start at $0 until internal trial or Stripe purchase. */
export const DEFAULT_CREDITS: Credits = {
  balanceUsd: 0,
  startingBalanceUsd: 0,
};
