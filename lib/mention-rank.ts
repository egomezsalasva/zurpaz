import type { Competitor } from "@/lib/brand/brand-fields";
import { landscapeEntities } from "@/lib/brand/competitors";
import { firstAliasIndex } from "@/lib/mentions";

export type MentionRank = {
  /** 1-based position of the brand among mentioned landscape entities. */
  brandRank: number | null;
  /** How many landscape entities appeared in the answer. */
  rankedTotal: number;
  /** Entity labels in first-mention order. */
  mentionOrder: string[];
};

export const EMPTY_MENTION_RANK: MentionRank = {
  brandRank: null,
  rankedTotal: 0,
  mentionOrder: [],
};

/** Deterministic rank: first occurrence of each known entity, earlier = better. */
export function mentionRankOf(
  text: string,
  brandNames: readonly string[],
  competitors: readonly (Competitor | string)[],
): MentionRank {
  const entities = landscapeEntities([...brandNames], [...competitors]);
  if (entities.length === 0 || !text.trim()) return EMPTY_MENTION_RANK;

  const found = entities
    .map((entity) => ({
      label: entity.label,
      index: entityFirstIndex(text, entity.aliases),
    }))
    .filter((row) => row.index >= 0)
    .sort(
      (left, right) =>
        left.index - right.index || left.label.localeCompare(right.label),
    );

  const mentionOrder = found.map((row) => row.label);
  const brandLabel = entities[0]?.label;
  const brandIndex =
    brandLabel === undefined ? -1 : mentionOrder.indexOf(brandLabel);

  return {
    brandRank: brandIndex >= 0 ? brandIndex + 1 : null,
    rankedTotal: mentionOrder.length,
    mentionOrder,
  };
}

function entityFirstIndex(text: string, aliases: readonly string[]): number {
  let best = -1;
  for (const alias of aliases) {
    const at = firstAliasIndex(text, alias);
    if (at < 0) continue;
    if (best < 0 || at < best) best = at;
  }
  return best;
}
