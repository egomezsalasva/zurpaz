export type BrandSettings = {
  names: string[];
  domains: string[];
  competitors: string[];
};

export const DEFAULT_BRAND: BrandSettings = {
  names: ["21 Analytics", "21 Travel Rule"],
  domains: ["21analytics.ch", "21analytics.co"],
  competitors: [
    "Notabene",
    "Sumsub",
    "VerifyVASP",
    "Shyft Network",
    "CryptoSwift",
    "CoolBitX",
  ],
};
