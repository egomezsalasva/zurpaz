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
        },
      ]),
    ).toEqual([
      {
        name: "Acme",
        domains: ["acme.com"],
        aliases: ["Acme Pay", "Acme Inc"],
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
      }),
    ).toEqual(["Acme", "Acme Pay", "Acme Inc"]);
  });
});
