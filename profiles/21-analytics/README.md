# 21 Analytics vertical profile (archived)

Industry-specific defaults that used to be hard-coded in live `lib/` for the 21 Analytics / Travel Rule product. Live code is now brand-driven and industry-agnostic; this pack is kept so we can re-wire for that customer later.

## Files

| File | Purpose |
|------|---------|
| `site-roots.ts` | First-party sites previously audited by default |
| `discovery-query.ts` | Competitor source search template (Travel Rule / crypto) |
| `recommendation-fallbacks.ts` | Travel Rule–specific fallback plan/task copy |
| `user-agents.ts` | Old HTTP User-Agent strings |

## Re-enable later (manual)

1. Restore workspace data from [`data-backup/`](../../data-backup/) (see its README).
2. Optionally import these modules from:
   - `lib/site-audit.ts` — use `SITE_ROOTS` when brand domains are empty or for a dedicated 21 Analytics mode
   - `lib/competitor-source-discovery.ts` — use `discoveryQuery` from this pack
   - `lib/overall-recommendations.ts` — use snippets from `recommendation-fallbacks.ts` in `fallbackPlan`
3. Prefer a feature flag or org profile over hardcoding again.

Do **not** import this profile from default app paths until multi-tenant / customer profiles exist.
