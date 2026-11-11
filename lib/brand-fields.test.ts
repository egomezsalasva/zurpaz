import { describe, expect, it } from "vitest";
import {
  competitorAliases,
  emptyCompetitor,
  normalizeCompetitors,
  normalizeHexColor,
} from "@/lib/brand-fields";
import { colorForName } from "@/lib/competitors";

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
        color: null,
      },
    ]);
  });

  it("keeps a valid manual color", () => {
    expect(
      normalizeCompetitors([
        { name: "Acme", domains: [], aliases: [], color: "#ABC" },
      ]),
    ).toEqual([
      {
        name: "Acme",
        domains: [],
        aliases: [],
        color: "#aabbcc",
      },
    ]);
  });

  it("dedupes primary names case-insensitively", () => {
    expect(normalizeCompetitors(["Acme", "acme"])).toEqual([
      emptyCompetitor("Acme"),
    ]);
  });
});

describe("normalizeHexColor", () => {
  it("normalizes 3 and 6 digit hex", () => {
    expect(normalizeHexColor("#AbC")).toBe("#aabbcc");
    expect(normalizeHexColor("112233")).toBe("#112233");
  });

  it("rejects invalid colors", () => {
    expect(normalizeHexColor("red")).toBeNull();
    expect(normalizeHexColor("")).toBeNull();
  });
});

describe("colorForName", () => {
  it("prefers a custom override over the palette", () => {
    expect(colorForName("Acme", ["Brand", "Acme"], { Acme: "#112233" })).toBe(
      "#112233",
    );
    expect(colorForName("Acme", ["Brand", "Acme"])).toBe("#2f6fed");
  });
});

describe("competitorAliases", () => {
  it("includes primary name and aliases without duplicates", () => {
    expect(
      competitorAliases({
        name: "Acme",
        domains: [],
        aliases: ["Acme Pay", "acme", "Acme Inc"],
        color: null,
      }),
    ).toEqual(["Acme", "Acme Pay", "Acme Inc"]);
  });
});
