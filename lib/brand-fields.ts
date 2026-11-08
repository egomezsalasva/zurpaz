export type BrandSettings = {
  names: string[];
  domains: string[];
  competitors: string[];
};

/** Empty workspace defaults (no demo brand). */
export const DEFAULT_BRAND: BrandSettings = {
  names: [],
  domains: [],
  competitors: [],
};
