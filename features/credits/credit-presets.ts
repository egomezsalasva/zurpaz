export const CREDIT_PRESETS = [10, 50, 100] as const;

export type CreditPreset = (typeof CREDIT_PRESETS)[number];

export function isCreditPreset(value: number): value is CreditPreset {
  return (CREDIT_PRESETS as readonly number[]).includes(value);
}

export function parseCreditAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100) / 100;
}
