import { describe, expect, it } from "vitest";
import { normalizeBrand } from "@/lib/brand/brand";
import {
  competitorAliases,
  emptyCompetitor,
  hasBrandIdentity,
  normalizeCompetitors,
  normalizeHexColor,
} from "@/lib/brand/brand-fields";
import {
  COMPETITOR_COLORS,
  closestShareOfVoiceRows,
  colorForName,
  entityColorsByName,
  pickDistinctColor,
} from "@/lib/brand/competitors";
import { isTemporaryOrgName } from "@/lib/workspace/org-name";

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

  it("never repeats an exact used palette color", () => {
    const used = [...COMPETITOR_COLORS];
    const picked = pickDistinctColor(used);
    expect(used.map((value) => value.toLowerCase())).not.toContain(picked);
    expect(picked).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("keeps successive picks unique", () => {
    const used: string[] = [];
    for (let index = 0; index < 15; index += 1) {
      const picked = pickDistinctColor(used);
      expect(used).not.toContain(picked);
      used.push(picked);
    }
    expect(new Set(used).size).toBe(15);
  });
});

describe("closestShareOfVoiceRows", () => {
  const shares = [
    { name: "A", mentioned: 10, total: 10 },
    { name: "B", mentioned: 9, total: 10 },
    { name: "C", mentioned: 8, total: 10 },
    { name: "D", mentioned: 7, total: 10 },
    { name: "E", mentioned: 6, total: 10 },
    { name: "F", mentioned: 5, total: 10 },
    { name: "G", mentioned: 4, total: 10 },
  ];

  it("shows brand plus next 4 when brand is first", () => {
    const list = [
      { name: "Brand", mentioned: 10, total: 10 },
      ...shares.map((share, index) => ({
        ...share,
        mentioned: 9 - index,
      })),
    ];
    const { above, preview, below, extra } = closestShareOfVoiceRows(
      list,
      "Brand",
      4,
    );
    expect(above).toEqual([]);
    expect(preview.map((item) => item.name)).toEqual([
      "Brand",
      "A",
      "B",
      "C",
      "D",
    ]);
    expect(below.map((item) => item.name)).toEqual(["E", "F", "G"]);
    expect(extra.map((item) => item.name)).toEqual(["E", "F", "G"]);
  });

  it("shows 1 above and 3 below when brand is second", () => {
    const { above, preview, below } = closestShareOfVoiceRows(
      [
        shares[0],
        { name: "Brand", mentioned: 8.5, total: 10 },
        ...shares.slice(1),
      ],
      "Brand",
      4,
    );
    expect(above).toEqual([]);
    expect(preview.map((item) => item.name)).toEqual([
      "A",
      "Brand",
      "B",
      "C",
      "D",
    ]);
    expect(below.map((item) => item.name)).toEqual(["E", "F", "G"]);
  });

  it("shows 2 above and 2 below when brand is in the middle", () => {
    const { above, preview, below, extra } = closestShareOfVoiceRows(
      [
        ...shares.slice(0, 3),
        { name: "Brand", mentioned: 6.5, total: 10 },
        ...shares.slice(3),
      ],
      "Brand",
      4,
    );
    expect(above.map((item) => item.name)).toEqual(["A"]);
    expect(preview.map((item) => item.name)).toEqual([
      "B",
      "C",
      "Brand",
      "D",
      "E",
    ]);
    expect(below.map((item) => item.name)).toEqual(["F", "G"]);
    expect(extra.map((item) => item.name)).toEqual(["A", "F", "G"]);
  });

  it("shows 4 above when brand is last", () => {
    const { above, preview, below, extra } = closestShareOfVoiceRows(
      [...shares, { name: "Brand", mentioned: 0, total: 10 }],
      "Brand",
      4,
    );
    expect(above.map((item) => item.name)).toEqual(["A", "B", "C"]);
    expect(preview.map((item) => item.name)).toEqual([
      "D",
      "E",
      "F",
      "G",
      "Brand",
    ]);
    expect(below).toEqual([]);
    expect(extra.map((item) => item.name)).toEqual(["A", "B", "C"]);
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
