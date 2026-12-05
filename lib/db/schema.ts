import {
  boolean,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { type BrandSettings, DEFAULT_BRAND } from "@/lib/brand/brand-fields";
import type { CreditLedgerEntryType } from "@/lib/credits/credit-ledger-fields";
import type { GitlabConnection } from "@/lib/gitlab/gitlab-fields";
import type {
  OverallRecommendationBoardMeta,
  TaskGitlabLink,
} from "@/lib/recommendations/overall/fields";
import type { DiscoveredSourcesStore } from "@/lib/recommendations/sources/recommendation-sources";

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clerkOrgId: text("clerk_org_id").notNull().unique(),
    name: text("name"),
    creditsBalanceUsd: numeric("credits_balance_usd", {
      precision: 12,
      scale: 6,
    })
      .notNull()
      .default("0"),
    startingBalanceUsd: numeric("starting_balance_usd", {
      precision: 12,
      scale: 6,
    })
      .notNull()
      .default("0"),
    stripeCustomerId: text("stripe_customer_id").unique(),
    brand: jsonb("brand")
      .$type<BrandSettings>()
      .notNull()
      .default({
        companyName: DEFAULT_BRAND.companyName,
        productNames: [...DEFAULT_BRAND.productNames],
        domains: [...DEFAULT_BRAND.domains],
        competitors: [...DEFAULT_BRAND.competitors],
        color: DEFAULT_BRAND.color,
      }),
    /** Daily AI prompt suggestion cache for this workspace. */
    suggestedPrompt: jsonb("suggested_prompt").$type<{
      day: string;
      text: string;
      brandKey?: string;
      /** Set when the suggestion was added as a prompt; hides it until the next day. */
      used?: boolean;
    } | null>(),
    /** Action-plan board meta (tasks live in recommendation_tasks). */
    recommendationBoard: jsonb(
      "recommendation_board",
    ).$type<OverallRecommendationBoardMeta | null>(),
    /** Discovered opportunity sources + per-host done/closed statuses. */
    opportunitySources: jsonb(
      "opportunity_sources",
    ).$type<DiscoveredSourcesStore | null>(),
    /** GitLab OAuth connection; access/refresh tokens are encrypted at rest. */
    gitlabConnection: jsonb(
      "gitlab_connection",
    ).$type<GitlabConnection | null>(),
    /** How often visibility autorun should execute active prompts. */
    visibilitySchedule: text("visibility_schedule")
      .$type<"daily" | "weekly" | "biweekly">()
      .notNull()
      .default("daily"),
    visibilityAutorunLastAt: timestamp("visibility_autorun_last_at", {
      withTimezone: true,
    }),
    visibilityAutorunNextAt: timestamp("visibility_autorun_next_at", {
      withTimezone: true,
    }),
    onboardingCompletedAt: timestamp("onboarding_completed_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("workspaces_visibility_autorun_next_at_idx").on(
      table.visibilityAutorunNextAt,
    ),
  ],
);

export const recommendationTasks = pgTable("recommendation_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  why: text("why").notNull(),
  action: text("action").notNull(),
  priority: text("priority").notNull(),
  category: text("category").notNull(),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  sampleId: text("sample_id").notNull().default(""),
  gitlab: jsonb("gitlab").$type<TaskGitlabLink | null>(),
  closedFromGitlab: boolean("closed_from_gitlab").notNull().default(false),
});

/** Logged interventions (site/content changes) for before/after visibility. */
export const recommendationEvents = pgTable("recommendation_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  note: text("note").notNull().default(""),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  promptIds: jsonb("prompt_ids").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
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
  potentialCompetitors: jsonb("potential_competitors").$type<{
    names: string[];
    knownKey: string;
  } | null>(),
});

export type { CreditLedgerEntryType };

export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    clerkOrgId: text("clerk_org_id").notNull(),
    entryType: text("entry_type").$type<CreditLedgerEntryType>().notNull(),
    amountUsd: numeric("amount_usd", { precision: 12, scale: 6 }).notNull(),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id").unique(),
    stripeVerifiedAt: timestamp("stripe_verified_at", { withTimezone: true }),
    /** HMAC of trial grant (server secret). Null = not spendable as trial. */
    grantSignature: text("grant_signature"),
    runId: uuid("run_id").references(() => runs.id, { onDelete: "set null" }),
    /** Visibility sample — debits for the same sample+engine are accumulated. */
    sampleId: text("sample_id"),
    engine: text("engine"),
    note: text("note"),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("credit_ledger_workspace_created_at_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
    index("credit_ledger_clerk_org_id_idx").on(table.clerkOrgId),
    index("credit_ledger_workspace_sample_engine_idx").on(
      table.workspaceId,
      table.sampleId,
      table.engine,
    ),
  ],
);

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type PromptRow = typeof prompts.$inferSelect;
export type NewPromptRow = typeof prompts.$inferInsert;
export type RunRow = typeof runs.$inferSelect;
export type NewRunRow = typeof runs.$inferInsert;
export type RecommendationTaskRow = typeof recommendationTasks.$inferSelect;
export type NewRecommendationTaskRow = typeof recommendationTasks.$inferInsert;
export type RecommendationEventRow = typeof recommendationEvents.$inferSelect;
export type NewRecommendationEventRow =
  typeof recommendationEvents.$inferInsert;
export type CreditLedgerRow = typeof creditLedger.$inferSelect;
export type NewCreditLedgerRow = typeof creditLedger.$inferInsert;
