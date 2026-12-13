import { describe, expect, it } from "vitest";
import type { LandscapeEntity } from "@/lib/brand/competitors";
import {
  competitorsForCitation,
  competitorsForCitationWithFetch,
  createCitationFetchBudget,
  matchCompetitorsOnCitation,
  pathMentionsAlias,
} from "@/lib/recommendations/sources/citation-competitors";

const rival: LandscapeEntity = {
  label: "Rival",
  aliases: ["Rival", "Rival Co"],
};
const other: LandscapeEntity = {
  label: "Other",
  aliases: ["Other", "OtherSoft"],
};

describe("pathMentionsAlias", () => {
  it("matches competitor slugs in third-party paths", () => {
    expect(
      pathMentionsAlias("https://g2.com/products/rival-co/reviews", "Rival Co"),
    ).toBe(true);
    expect(pathMentionsAlias("https://g2.com/products/acme", "Rival")).toBe(
      false,
    );
  });
});

describe("matchCompetitorsOnCitation", () => {
  it("matches title and path without using domains", () => {
    expect(
      matchCompetitorsOnCitation({
        citation: {
          url: "https://reviews.example/list",
          title: "Why Rival wins in 2026",
        },
        candidates: [rival, other],
      }),
    ).toEqual(["Rival"]);

    expect(
      matchCompetitorsOnCitation({
        citation: {
          url: "https://directory.example/tools/othersoft",
          title: "Top tools",
        },
        candidates: [rival, other],
      }),
    ).toEqual(["Other"]);
  });
});

describe("competitorsForCitation", () => {
  it("uses single-citation single-competitor fallback", () => {
    expect(
      competitorsForCitation({
        citation: {
          url: "https://directory.example/list",
          title: "Generic list",
        },
        candidates: [rival],
        citationCountInAnswer: 1,
      }),
    ).toEqual(["Rival"]);
  });

  it("does not smear all competitors onto every link", () => {
    expect(
      competitorsForCitation({
        citation: {
          url: "https://news.example/story",
          title: "Industry roundup",
        },
        candidates: [rival, other],
        citationCountInAnswer: 3,
      }),
    ).toEqual([]);
  });
});

describe("competitorsForCitationWithFetch", () => {
  it("attributes from fetched page text when title and path miss", async () => {
    const names = await competitorsForCitationWithFetch({
      citation: {
        url: "https://roundup.example/best-tools",
        title: "Best tools",
      },
      candidates: [rival, other],
      citationCountInAnswer: 2,
      budget: createCitationFetchBudget(),
      fetchHtml: async () =>
        "<html><body>Teams love Rival for reporting.</body></html>",
    });
    expect(names).toEqual(["Rival"]);
  });

  it("returns empty when fetch finds no candidates", async () => {
    const names = await competitorsForCitationWithFetch({
      citation: {
        url: "https://roundup.example/best-tools",
        title: "Best tools",
      },
      candidates: [rival, other],
      citationCountInAnswer: 2,
      budget: createCitationFetchBudget(),
      fetchHtml: async () => "<html><body>No vendors named.</body></html>",
    });
    expect(names).toEqual([]);
  });
});
