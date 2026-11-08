import { numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const workspaces = pgTable("workspaces", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkOrgId: text("clerk_org_id").notNull().unique(),
  name: text("name"),
  creditsBalanceUsd: numeric("credits_balance_usd", {
    precision: 12,
    scale: 6,
  })
    .notNull()
    .default("5"),
  startingBalanceUsd: numeric("starting_balance_usd", {
    precision: 12,
    scale: 6,
  })
    .notNull()
    .default("5"),
  onboardingCompletedAt: timestamp("onboarding_completed_at", {
    withTimezone: true,
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
