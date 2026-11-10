import { describe, expect, it } from "vitest";
import { mentionRankOf } from "@/lib/mention-rank";

describe("mentionRankOf", () => {
  it("orders entities by first mention", () => {
    const rank = mentionRankOf(
      "People often pick Globex, then Acme, and sometimes Initech.",
      ["Acme"],
      ["Globex", "Initech"],
    );
    expect(rank.mentionOrder).toEqual(["Globex", "Acme", "Initech"]);
    expect(rank.brandRank).toBe(2);
    expect(rank.rankedTotal).toBe(3);
  });

  it("returns null brand rank when the brand is absent", () => {
    const rank = mentionRankOf(
      "Globex and Initech are common choices.",
      ["Acme"],
      ["Globex", "Initech"],
    );
    expect(rank.brandRank).toBeNull();
    expect(rank.mentionOrder).toEqual(["Globex", "Initech"]);
    expect(rank.rankedTotal).toBe(2);
  });

  it("uses the earliest alias for the brand entity", () => {
    const rank = mentionRankOf(
      "Try Acme Pay after comparing Globex.",
      ["Acme", "Acme Pay"],
      ["Globex"],
    );
    expect(rank.mentionOrder).toEqual(["Acme", "Globex"]);
    expect(rank.brandRank).toBe(1);
  });

  it("ignores empty answers", () => {
    expect(mentionRankOf("", ["Acme"], ["Globex"])).toEqual({
      brandRank: null,
      rankedTotal: 0,
      mentionOrder: [],
    });
  });
});
