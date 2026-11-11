import { describe, expect, it } from "vitest";
import {
  competitorAliases,
  emptyCompetitor,
  normalizeCompetitors,
} from "@/lib/brand-fields";

describe("normalizeCompetitors", () => {
  it("migrates legacy string entries", () => {
    expect(normalizeCompetitors(["Acme", " Globex "])).toEqual([
      emptyCompetitor("Acme"),
      emptyCompetitor("Globex"),
    ]);
  });

  it("merges productNames and otherNames into aliases", () => {
    expect(
      normalizeCompetitors([
        {
          name: "Acme",
          domains: ["acme.com"],
          productNames: ["Acme Pay"],
          otherNames: ["Acme Inc"],
          brandColor: "#2F6FED",
        },
      ]),
    ).toEqual([
      {
        name: "Acme",
        domains: ["acme.com"],
        aliases: ["Acme Pay", "Acme Inc"],
        brandColor: "#2f6fed",
        brandColorHistory: ["#2f6fed"],
      },
    ]);
  });

  it("keeps brandColorHistory order and dedupes", () => {
    expect(
      normalizeCompetitors([
        {
          name: "Acme",
          domains: [],
          aliases: [],
          brandColor: "#2f6fed",
          brandColorHistory: ["#2F6FED", "#db2777", "#2f6fed"],
        },
      ]),
    ).toEqual([
      {
        name: "Acme",
        domains: [],
        aliases: [],
        brandColor: "#2f6fed",
        brandColorHistory: ["#2f6fed", "#db2777"],
      },
    ]);
  });

  it("dedupes primary names case-insensitively", () => {
    expect(normalizeCompetitors(["Acme", "acme"])).toEqual([
      emptyCompetitor("Acme"),
    ]);
  });
});

describe("competitorAliases", () => {
  it("includes primary name and aliases without duplicates", () => {
    expect(
      competitorAliases({
        name: "Acme",
        domains: [],
        aliases: ["Acme Pay", "acme", "Acme Inc"],
        brandColor: null,
        brandColorHistory: [],
      }),
    ).toEqual(["Acme", "Acme Pay", "Acme Inc"]);
  });
});
