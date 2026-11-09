import {
  boolean,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { type BrandSettings, DEFAULT_BRAND } from "@/lib/brand-fields";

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
  brand: jsonb("brand")
    .$type<BrandSettings>()
    .notNull()
    .default({
      names: [...DEFAULT_BRAND.names],
      domains: [...DEFAULT_BRAND.domains],
      competitors: [...DEFAULT_BRAND.competitors],
    }),
  /** Daily AI prompt suggestion cache for this workspace. */
  suggestedPrompt: jsonb("suggested_prompt").$type<{
    day: string;
    text: string;
    brandKey?: string;
  } | null>(),
  onboardingCompletedAt: timestamp("onboarding_completed_at", {
    withTimezone: true,
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const prompts = pgTable("prompts", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  country: text("country").notNull(),
  language: text("language").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const runs = pgTable("runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /** Kept even if the prompt row is later deleted (answer history). */
  promptId: uuid("prompt_id").notNull(),
  promptText: text("prompt_text").notNull(),
  country: text("country").notNull(),
  language: text("language").notNull(),
  engine: text("engine").notNull(),
  status: text("status").notNull(),
  answer: text("answer").notNull(),
  citations: jsonb("citations")
    .$type<{ url: string; title: string }[]>()
    .notNull()
    .default([]),
  mentioned: boolean("mentioned").notNull(),
  searched: boolean("searched").notNull(),
  model: text("model").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  error: text("error").notNull().default(""),
  costUsd: numeric("cost_usd", { precision: 12, scale: 6 }),
  costSource: text("cost_source"),
  feeUsd: numeric("fee_usd", { precision: 12, scale: 6 }),
  sampleId: text("sample_id"),
});

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type PromptRow = typeof prompts.$inferSelect;
export type NewPromptRow = typeof prompts.$inferInsert;
export type RunRow = typeof runs.$inferSelect;
export type NewRunRow = typeof runs.$inferInsert;
