import { describe, expect, it } from "vitest";
import type { BrandSettings } from "@/lib/brand/brand-fields";
import { isCompetitorOwnedHost } from "@/lib/recommendations/sources/competitor-owned-host";

const brand: BrandSettings = {
  companyName: "Acme",
  productNames: [],
  domains: ["acme.example"],
  competitors: [
    {
      name: "Rival Co",
      domains: ["rival.example"],
      aliases: ["RivalApp"],
      color: null,
    },
  ],
  color: null,
};

describe("isCompetitorOwnedHost", () => {
  it("matches competitor domains from settings", () => {
    expect(isCompetitorOwnedHost("rival.example", brand)).toBe(true);
    expect(isCompetitorOwnedHost("www.rival.example", brand)).toBe(true);
    expect(isCompetitorOwnedHost("docs.rival.example", brand)).toBe(true);
  });

  it("matches hostnames that look like the competitor name or alias", () => {
    expect(isCompetitorOwnedHost("rivalco.com", brand)).toBe(true);
    expect(isCompetitorOwnedHost("blog.rivalapp.io", brand)).toBe(true);
  });

  it("does not match third-party hosts", () => {
    expect(isCompetitorOwnedHost("directory.example", brand)).toBe(false);
    expect(isCompetitorOwnedHost("g2.com", brand)).toBe(false);
  });
});
