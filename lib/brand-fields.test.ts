import { describe, expect, it } from "vitest";
import { normalizeBrand } from "@/lib/brand";
import {
  competitorAliases,
  emptyCompetitor,
  hasBrandIdentity,
  normalizeCompetitors,
  normalizeHexColor,
} from "@/lib/brand-fields";
import {
  closestShareOfVoiceRows,
  colorForName,
  entityColorsByName,
  pickDistinctColor,
} from "@/lib/competitors";
import { isTemporaryOrgName } from "@/lib/org-name";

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

describe("normalizeBrand", () => {
  it("keeps a valid company color", () => {
    expect(
      normalizeBrand({
        companyName: "Acme",
        productNames: [],
        domains: [],
        competitors: [],
        color: "#ABC",
      }).color,
    ).toBe("#aabbcc");
  });

  it("defaults missing company color to null", () => {
    expect(normalizeBrand({ companyName: "Acme" }).color).toBeNull();
  });

  it("skips invalid product names and domains on read", () => {
    expect(
      normalizeBrand({
        companyName: "Acme",
        productNames: ["Pay", "", "  ", null, "Pay", "Docs"],
        domains: ["acme.com", "", "not a domain", "https://www.acme.com/path"],
      }),
    ).toEqual({
      companyName: "Acme",
      productNames: ["Pay", "Docs"],
      domains: ["acme.com"],
      competitors: [],
      color: null,
    });
  });

  it("clears temporary Clerk org labels from companyName", () => {
    expect(normalizeBrand({ companyName: "Workspace" }).companyName).toBe("");
    expect(normalizeBrand({ companyName: "jane org" }).companyName).toBe("");
    expect(hasBrandIdentity(normalizeBrand({ companyName: "jane org" }))).toBe(
      false,
    );
  });
});

describe("isTemporaryOrgName", () => {
  it("detects placeholder org labels", () => {
    expect(isTemporaryOrgName("Workspace")).toBe(true);
    expect(isTemporaryOrgName("jane org")).toBe(true);
    expect(isTemporaryOrgName("Acme")).toBe(false);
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

describe("entityColorsByName", () => {
  it("includes brand and competitor overrides by label", () => {
    expect(
      entityColorsByName(
        {
          companyName: "Zurpaz",
          productNames: [],
          domains: [],
          competitors: [],
          color: "#111111",
        },
        [
          {
            name: "Acme",
            domains: [],
            aliases: [],
            color: "#222222",
          },
        ],
      ),
    ).toEqual({
      Zurpaz: "#111111",
      Acme: "#222222",
    });
  });
});

describe("pickDistinctColor", () => {
  it("avoids colors already in use", () => {
    const used = ["#0f8f78", "#2f6fed", "#7c3aed"];
    const picked = pickDistinctColor(used, used);
    expect(used).not.toContain(picked);
    expect(picked).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("closestShareOfVoiceRows", () => {
  it("keeps brand and the closest competitors by share rate", () => {
    const shares = [
      { name: "FarAhead", mentioned: 10, total: 10 },
      { name: "Brand", mentioned: 5, total: 10 },
      { name: "Near", mentioned: 4, total: 10 },
      { name: "AlsoNear", mentioned: 6, total: 10 },
      { name: "Mid", mentioned: 2, total: 10 },
      { name: "Far", mentioned: 0, total: 10 },
    ];
    const { preview, extra } = closestShareOfVoiceRows(shares, "Brand", 2);
    expect(preview.map((item) => item.name)).toEqual([
      "Brand",
      "Near",
      "AlsoNear",
    ]);
    expect(extra.map((item) => item.name)).toEqual(["FarAhead", "Mid", "Far"]);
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
