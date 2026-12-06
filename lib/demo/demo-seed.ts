import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { brandAliases } from "@/lib/brand/brand-fields";
import {
  type CallUsage,
  estimateCostUsd,
  platformFeeUsd,
  roundUsd,
} from "@/lib/cost";
import {
  requireTrialCreditSecret,
  signTrialGrant,
} from "@/lib/credits/trial-credit-signature";
import { getAdminDb } from "@/lib/db/admin";
import {
  creditLedger,
  prompts,
  recommendationEvents,
  recommendationTasks,
  runs,
  workspaces,
} from "@/lib/db/schema";
import { answerMentionsBrand } from "@/lib/mentions";
import { CHATGPT_MODEL, GEMINI_MODEL, PERPLEXITY_MODEL } from "@/lib/models";
import { ENGINES, type Engine } from "@/lib/runs/run-fields";

const DEMO_DIR = join(process.cwd(), "data/demo");
const SAMPLE_CONFIG_PATH = join(DEMO_DIR, "sample-config.json");
/** Rough chars-per-token for demo cost estimates. */
const CHARS_PER_TOKEN = 4;

export type DemoDatasetInfo = {
  id: string;
  label: string;
  companyName: string;
};

type FixturePrompt = {
  id: string;
  text: string;
  country: string;
  language: string;
  active: boolean;
};

type FixtureSample = {
  id: string;
  createdAt: string;
  mentionRate: number;
};

type FixtureTask = {
  id: string;
  title: string;
  why: string;
  action: string;
  priority: string;
  category: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  sampleId: string;
};

type FixtureEvent = {
  id: string;
  title: string;
  note: string;
  occurredAt: string;
  promptIds: string[];
  createdAt: string;
  updatedAt: string;
};

type CitationSite = {
  host: string;
  title: string;
};

type Fixture = {
  label?: string;
  name: string;
  visibilitySchedule: "daily" | "weekly" | "biweekly";
  brand: {
    companyName: string;
    productNames: string[];
    domains: string[];
    color: string | null;
    competitors: {
      name: string;
      domains: string[];
      aliases: string[];
      color: string | null;
    }[];
  };
  suggestedPromptText: string;
  credits: {
    trialUsd: number;
    purchaseUsd: number;
    startingBalanceUsd: number;
  };
  citationSites?: CitationSite[];
  prompts: FixturePrompt[];
  samples?: FixtureSample[];
  board: {
    summary: string;
    plan: string;
    updatedAt: string;
    lastSampleId: string;
  };
  tasks: FixtureTask[];
  opportunitySources: {
    discoveredAt: string;
    competitorKey: string;
    statuses: Record<string, "done" | "closed">;
    sources: {
      host: string;
      competitorMentions: number;
      competitors: string[];
      brandMentions: number;
      brandDomainHits: number;
      exampleTitle: string;
      exampleUrl: string;
      origins: ("run" | "search")[];
      contactEmail: string | null;
      contactFormUrl: string | null;
      contacts: {
        name: string;
        role: string;
        profileUrl: string;
        source: "site" | "linkedin" | "search";
      }[];
    }[];
  };
  events: FixtureEvent[];
};

export function listDemoDatasetIds(): string[] {
  return readdirSync(DEMO_DIR)
    .filter(
      (name) =>
        name.endsWith(".json") &&
        name !== "sample-config.json" &&
        !name.startsWith("_"),
    )
    .map((name) => name.replace(/\.json$/, ""))
    .sort();
}

export function listDemoDatasets(): DemoDatasetInfo[] {
  const datasets = listDemoDatasetIds().map((id) => {
    const fixture = loadFixture(id);
    return {
      id,
      label: fixture.label ?? id,
      companyName: fixture.brand.companyName,
    };
  });
  // Put the video-friendly generic dataset first; keep others alphabetical.
  return datasets.sort((left, right) => {
    if (left.id === "generic") return -1;
    if (right.id === "generic") return 1;
    return left.id.localeCompare(right.id);
  });
}

export function resolveDemoDatasetId(companyName: string): string | null {
  const needle = companyName.trim().toLowerCase();
  if (!needle) return null;
  for (const dataset of listDemoDatasets()) {
    if (dataset.companyName.trim().toLowerCase() === needle) {
      return dataset.id;
    }
  }
  return null;
}

export async function seedDemoDataset(input: {
  clerkOrgId: string;
  dataset: string;
}): Promise<{ workspaceId: string; dataset: string; label: string }> {
  const dataset = input.dataset.trim().toLowerCase();
  const available = listDemoDatasetIds();
  if (!available.includes(dataset)) {
    throw new Error(
      `Unknown demo dataset "${dataset}". Available: ${available.join(", ")}`,
    );
  }

  const secret = requireTrialCreditSecret();
  const fixture = loadFixture(dataset);
  const samples = fixture.samples?.length
    ? fixture.samples
    : buildDailySamples(loadSampleConfig());
  const latestSample = samples[samples.length - 1]!;
  const db = getAdminDb();

  const brandKey = brandAliases(fixture.brand)
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join("|");

  const suggestedPrompt = {
    day: new Date().toISOString().slice(0, 10),
    text: fixture.suggestedPromptText,
    brandKey,
    used: false as boolean | undefined,
  };

  const sourcesPreview = fixture.opportunitySources.sources.slice(0, 4);
  const now = new Date();
  const brandDomain =
    fixture.brand.domains.find((domain) => domain.trim()) ?? "example.com";
  const citationSites = fixture.citationSites?.length
    ? fixture.citationSites
    : fixture.opportunitySources.sources.slice(0, 3).map((source) => ({
        host: source.host,
        title: source.exampleTitle,
      }));

  const existing = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.clerkOrgId, input.clerkOrgId))
    .limit(1);

  let workspaceId = existing[0]?.id;
  if (workspaceId) {
    await db
      .delete(creditLedger)
      .where(eq(creditLedger.workspaceId, workspaceId));
    await db.delete(runs).where(eq(runs.workspaceId, workspaceId));
    await db
      .delete(recommendationEvents)
      .where(eq(recommendationEvents.workspaceId, workspaceId));
    await db
      .delete(recommendationTasks)
      .where(eq(recommendationTasks.workspaceId, workspaceId));
    await db.delete(prompts).where(eq(prompts.workspaceId, workspaceId));
  } else {
    workspaceId = randomUUID();
    await db.insert(workspaces).values({
      id: workspaceId,
      clerkOrgId: input.clerkOrgId,
      name: fixture.name,
    });
  }

  const trialUsd = roundUsd(fixture.credits.trialUsd);
  const purchaseUsd = roundUsd(fixture.credits.purchaseUsd);
  const startingBalanceUsd = roundUsd(trialUsd + purchaseUsd);

  const aliases = brandAliases(fixture.brand);
  // Seed every prompt (incl. inactive) so toggling archive never leaves gaps.
  const runRows = buildRuns({
    workspaceId,
    brandName: fixture.brand.companyName,
    productName: fixture.brand.productNames[0] ?? fixture.brand.companyName,
    brandAliases: aliases,
    brandDomain,
    citationSites,
    competitors: fixture.brand.competitors.map((item) => item.name),
    prompts: fixture.prompts,
    samples,
  });
  assertCompleteDemoRuns({
    prompts: fixture.prompts,
    samples,
    runs: runRows,
  });

  const spentUsd = roundUsd(
    runRows.reduce((sum, run) => {
      const cost = Number(run.costUsd ?? 0);
      const fee = Number(run.feeUsd ?? 0);
      return sum + cost + fee;
    }, 0),
  );
  const remainingUsd = roundUsd(Math.max(0, startingBalanceUsd - spentUsd));

  await db
    .update(workspaces)
    .set({
      name: fixture.name,
      brand: fixture.brand,
      suggestedPrompt,
      recommendationBoard: {
        summary: fixture.board.summary,
        plan: fixture.board.plan,
        updatedAt: latestSample.createdAt,
        lastSampleId: latestSample.id,
        sourcesPreview,
      },
      opportunitySources: {
        ...fixture.opportunitySources,
        discoveredAt: latestSample.createdAt,
      },
      visibilitySchedule: fixture.visibilitySchedule,
      visibilityAutorunLastAt: null,
      visibilityAutorunNextAt: null,
      onboardingCompletedAt: now,
      creditsBalanceUsd: remainingUsd.toFixed(6),
      startingBalanceUsd: startingBalanceUsd.toFixed(6),
      gitlabConnection: null,
    })
    .where(eq(workspaces.id, workspaceId));

  await db.insert(prompts).values(
    fixture.prompts.map((prompt) => ({
      id: prompt.id,
      workspaceId,
      text: prompt.text,
      country: prompt.country,
      language: prompt.language,
      active: prompt.active,
      createdAt: now,
    })),
  );

  for (const chunk of chunkArray(runRows, 80)) {
    await db.insert(runs).values(chunk);
  }

  await db.insert(recommendationTasks).values(
    fixture.tasks.map((task) => ({
      id: task.id,
      workspaceId,
      title: task.title,
      why: task.why,
      action: task.action,
      priority: task.priority,
      category: task.category,
      status: task.status,
      createdAt: new Date(mapLegacyDate(task.createdAt, samples)),
      updatedAt: new Date(mapLegacyDate(task.updatedAt, samples)),
      sampleId: mapLegacySampleId(task.sampleId, samples),
      gitlab: null,
      closedFromGitlab: false,
    })),
  );

  await db.insert(recommendationEvents).values(
    fixture.events.map((event) => {
      const occurredAt = mapLegacyDate(event.occurredAt, samples);
      return {
        id: event.id,
        workspaceId,
        title: event.title,
        note: event.note,
        occurredAt: new Date(occurredAt),
        promptIds: event.promptIds,
        createdAt: new Date(occurredAt),
        updatedAt: new Date(occurredAt),
      };
    }),
  );

  const grantSignature = signTrialGrant({
    workspaceId,
    clerkOrgId: input.clerkOrgId,
    amountUsd: trialUsd,
    secret,
  });

  const firstSampleAt = new Date(samples[0]!.createdAt);
  await db.insert(creditLedger).values([
    {
      id: randomUUID(),
      workspaceId,
      clerkOrgId: input.clerkOrgId,
      entryType: "trial",
      amountUsd: trialUsd.toFixed(6),
      grantSignature,
      note: "Demo trial credit",
      createdAt: new Date(firstSampleAt.getTime() - 14 * 24 * 60 * 60 * 1000),
    },
    {
      id: randomUUID(),
      workspaceId,
      clerkOrgId: input.clerkOrgId,
      entryType: "purchase",
      amountUsd: purchaseUsd.toFixed(6),
      stripeCheckoutSessionId: `demo_cs_${input.clerkOrgId.slice(-8)}`,
      stripePaymentIntentId: `demo_pi_${input.clerkOrgId.slice(-8)}`,
      stripeVerifiedAt: new Date(
        firstSampleAt.getTime() - 7 * 24 * 60 * 60 * 1000,
      ),
      note: "Demo credit purchase",
      createdAt: new Date(firstSampleAt.getTime() - 7 * 24 * 60 * 60 * 1000),
    },
  ]);

  const debitBySampleEngine = new Map<
    string,
    {
      sampleId: string;
      engine: string;
      amountUsd: number;
      runId: string;
      createdAt: Date;
    }
  >();
  for (const run of runRows) {
    const sampleId = run.sampleId ?? "";
    if (!sampleId) continue;
    const cost = Number(run.costUsd ?? 0);
    const fee = Number(run.feeUsd ?? 0);
    const amount = roundUsd(cost + fee);
    if (amount <= 0) continue;
    const key = `${sampleId}|${run.engine}`;
    const existing = debitBySampleEngine.get(key);
    if (existing) {
      existing.amountUsd = roundUsd(existing.amountUsd + amount);
      existing.runId = run.id;
      if (run.createdAt > existing.createdAt) {
        existing.createdAt = run.createdAt;
      }
    } else {
      debitBySampleEngine.set(key, {
        sampleId,
        engine: run.engine,
        amountUsd: amount,
        runId: run.id,
        createdAt: run.createdAt,
      });
    }
  }

  const debitRows = [...debitBySampleEngine.values()].map((debit) => ({
    id: randomUUID(),
    workspaceId,
    clerkOrgId: input.clerkOrgId,
    entryType: "debit" as const,
    amountUsd: debit.amountUsd.toFixed(6),
    runId: debit.runId,
    sampleId: debit.sampleId,
    engine: debit.engine,
    note: "Demo visibility run",
    createdAt: debit.createdAt,
  }));
  for (const chunk of chunkArray(debitRows, 80)) {
    await db.insert(creditLedger).values(chunk);
  }

  return {
    workspaceId,
    dataset,
    label: fixture.label ?? dataset,
  };
}

function loadFixture(dataset: string): Fixture {
  const path = join(DEMO_DIR, `${dataset}.json`);
  return JSON.parse(readFileSync(path, "utf8")) as Fixture;
}

type SampleConfig = {
  days: number;
  mentionStart: number;
  mentionEnd: number;
};

function loadSampleConfig(): SampleConfig {
  const raw = JSON.parse(
    readFileSync(SAMPLE_CONFIG_PATH, "utf8"),
  ) as Partial<SampleConfig>;
  const days = Math.max(30, Math.floor(Number(raw.days) || 35));
  const mentionStart = clampRate(Number(raw.mentionStart) || 0.12);
  const mentionEnd = clampRate(Number(raw.mentionEnd) || 0.48);
  return { days, mentionStart, mentionEnd };
}

function buildDailySamples(
  config: SampleConfig,
  now = new Date(),
): FixtureSample[] {
  const samples: FixtureSample[] = [];
  for (let offset = config.days - 1; offset >= 0; offset -= 1) {
    const day = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - offset,
        14,
        0,
        0,
      ),
    );
    const progress =
      config.days <= 1 ? 1 : (config.days - 1 - offset) / (config.days - 1);
    const mentionRate =
      config.mentionStart +
      (config.mentionEnd - config.mentionStart) * progress;
    samples.push({
      id: `demo-sample-${day.toISOString().slice(0, 10)}`,
      createdAt: day.toISOString(),
      mentionRate: roundUsd(mentionRate),
    });
  }
  return samples;
}

/** Map legacy fixture sample ids (demo-sample-01..10) onto the daily series. */
function mapLegacySampleId(legacy: string, samples: FixtureSample[]): string {
  const match = /^demo-sample-(\d+)$/.exec(legacy.trim());
  if (!match || samples.length === 0) {
    return samples[samples.length - 1]?.id ?? legacy;
  }
  const oldIndex = Math.max(0, Number(match[1]) - 1);
  const oldMax = 9;
  const pos = Math.round((oldIndex / oldMax) * (samples.length - 1));
  return samples[Math.min(samples.length - 1, Math.max(0, pos))]!.id;
}

/** Stretch legacy fixture timestamps across the generated sample window. */
function mapLegacyDate(iso: string, samples: FixtureSample[]): string {
  if (samples.length === 0) return iso;
  const first = new Date(samples[0]!.createdAt).getTime();
  const last = new Date(samples[samples.length - 1]!.createdAt).getTime();
  const value = new Date(iso).getTime();
  if (
    !Number.isFinite(value) ||
    !Number.isFinite(first) ||
    !Number.isFinite(last)
  ) {
    return samples[samples.length - 1]!.createdAt;
  }
  // Fixture history spans roughly Sep 2025 → Jan 2026; map into sample window.
  const legacyStart = Date.parse("2025-09-15T00:00:00.000Z");
  const legacyEnd = Date.parse("2026-01-19T23:59:59.000Z");
  const clamped = Math.min(legacyEnd, Math.max(legacyStart, value));
  const progress =
    legacyEnd === legacyStart
      ? 1
      : (clamped - legacyStart) / (legacyEnd - legacyStart);
  return new Date(first + (last - first) * progress).toISOString();
}

function clampRate(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Provider usage shaped like real web-search visibility calls.
 * Stub answers are short, so we expand toward typical retrieved-context +
 * cited-answer sizes instead of billing the stub text alone.
 */
function estimateDemoRunCost(input: {
  engine: Engine;
  promptText: string;
  answer: string;
  key: string;
}): { costUsd: number; feeUsd: number } {
  const promptTokens = Math.ceil(input.promptText.length / CHARS_PER_TOKEN);
  const stubAnswerTokens = Math.ceil(input.answer.length / CHARS_PER_TOKEN);
  const answerTokens =
    420 + stubAnswerTokens + Math.floor(hashUnit(`${input.key}|out`) * 380);

  // Tool/system instructions + retrieved search snippets billed as input.
  const systemTokens = 900 + Math.floor(hashUnit(`${input.key}|sys`) * 500);
  const searchContentTokens =
    input.engine === "chatgpt"
      ? 4200 + Math.floor(hashUnit(`${input.key}|ctx`) * 3800)
      : input.engine === "gemini"
        ? 2800 + Math.floor(hashUnit(`${input.key}|ctx`) * 2600)
        : 900 + Math.floor(hashUnit(`${input.key}|ctx`) * 1400);

  const inputTokens = systemTokens + promptTokens + searchContentTokens;
  const cachedTokens = Math.floor(
    inputTokens * (0.08 + hashUnit(`${input.key}|cache`) * 0.18),
  );
  // Web-enabled calls almost always search once; often twice; rarely three.
  const searchCalls =
    1 +
    (hashUnit(`${input.key}|search`) < 0.42 ? 1 : 0) +
    (hashUnit(`${input.key}|search2`) < 0.1 ? 1 : 0);

  const usage: CallUsage = {
    inputTokens,
    cachedTokens: Math.min(cachedTokens, inputTokens),
    outputTokens: answerTokens,
    searchCalls,
  };
  const costUsd = estimateCostUsd(input.engine, usage);
  return { costUsd, feeUsd: platformFeeUsd(costUsd) };
}

function buildRuns(input: {
  workspaceId: string;
  brandName: string;
  productName: string;
  brandAliases: string[];
  brandDomain: string;
  citationSites: CitationSite[];
  competitors: string[];
  prompts: FixturePrompt[];
  samples: FixtureSample[];
}) {
  const rows: {
    id: string;
    workspaceId: string;
    promptId: string;
    promptText: string;
    country: string;
    language: string;
    engine: string;
    status: string;
    answer: string;
    citations: { url: string; title: string }[];
    mentioned: boolean;
    searched: boolean;
    model: string;
    createdAt: Date;
    error: string;
    costUsd: string | null;
    costSource: string | null;
    feeUsd: string | null;
    sampleId: string;
    potentialCompetitors: { names: string[]; knownKey: string } | null;
  }[] = [];

  const sampleCount = Math.max(1, input.samples.length);
  const runSlots = input.prompts.flatMap((prompt) =>
    ENGINES.map((engine) => ({ prompt, engine })),
  );

  for (let sampleIndex = 0; sampleIndex < input.samples.length; sampleIndex++) {
    const sample = input.samples[sampleIndex]!;
    const sampleProgress =
      sampleCount <= 1 ? 1 : sampleIndex / (sampleCount - 1);
    // Exact per-sample mention sets → smooth SoV instead of binomial noise.
    const competitorHits = competitorHitSets({
      competitors: input.competitors,
      sampleId: sample.id,
      sampleProgress,
      slots: runSlots.map((slot) => `${slot.prompt.id}|${slot.engine}`),
    });

    for (const { prompt, engine } of runSlots) {
      const key = `${sample.id}|${prompt.id}|${engine}`;
      const slotKey = `${prompt.id}|${engine}`;
      const wantMention = hashUnit(key) < sample.mentionRate;
      // Always name real options in the answer body — empty competitor lists look
      // like a failed model response in demos (especially restaurant).
      const hitCompetitors = (competitorHits.get(slotKey) ?? []).slice(0, 3);
      const namedCompetitors =
        hitCompetitors.length > 0
          ? hitCompetitors
          : input.competitors.slice(0, Math.min(2, input.competitors.length));
      const citationCompetitor =
        namedCompetitors[0] ?? input.competitors[0] ?? "a competitor";
      const createdAt = new Date(
        new Date(sample.createdAt).getTime() +
          ENGINES.indexOf(engine) * 1000 +
          hashUnit(`${key}|skew`) * 20_000,
      );

      const answer = buildAnswer({
        brandName: input.brandName,
        productName: input.productName,
        namedCompetitors,
        mentioned: wantMention,
        engine,
      });
      if (!answer.trim()) {
        throw new Error(`Demo seed produced an empty answer for ${key}`);
      }
      // Match production: mentioned is derived from answer text, not the intent flag.
      const mentioned = answerMentionsBrand(answer, input.brandAliases);
      const { costUsd, feeUsd } = estimateDemoRunCost({
        engine,
        promptText: prompt.text,
        answer,
        key,
      });

      rows.push({
        id: uuidFromKey(key),
        workspaceId: input.workspaceId,
        promptId: prompt.id,
        promptText: prompt.text,
        country: prompt.country,
        language: prompt.language,
        engine,
        status: "ok",
        answer,
        citations: buildCitations({
          brandName: input.brandName,
          brandDomain: input.brandDomain,
          competitor: citationCompetitor,
          citationSites: input.citationSites,
          mentioned,
          key,
        }),
        mentioned,
        searched: true,
        model: modelFor(engine),
        createdAt,
        error: "",
        costUsd: costUsd.toFixed(6),
        costSource: "estimated",
        feeUsd: feeUsd.toFixed(6),
        sampleId: sample.id,
        potentialCompetitors:
          hashUnit(`${key}|pc`) < 0.35
            ? {
                names: input.competitors.slice(0, 3),
                knownKey: [input.brandName, ...input.competitors]
                  .map((name) => name.toLowerCase())
                  .sort()
                  .join("|"),
              }
            : null,
      });
    }
  }

  return rows;
}

/**
 * Stable competitor share targets by fixture order (leader → long-tail).
 * Soft drift over the window; no per-run randomness in the daily rate.
 */
const COMPETITOR_BASE_RATES = [0.62, 0.5, 0.38, 0.27, 0.18] as const;

function competitorHitSets(input: {
  competitors: string[];
  sampleId: string;
  sampleProgress: number;
  slots: string[];
}): Map<string, string[]> {
  const hits = new Map<string, string[]>();
  for (const slot of input.slots) hits.set(slot, []);

  const total = input.slots.length;
  for (let index = 0; index < input.competitors.length; index++) {
    const name = input.competitors[index]!;
    const base =
      COMPETITOR_BASE_RATES[
        Math.min(index, COMPETITOR_BASE_RATES.length - 1)
      ] ?? 0.15;
    // Slow drift only (±3pp across the whole series).
    const drift =
      (input.sampleProgress - 0.5) * 0.06 * (index % 2 === 0 ? 1 : -1);
    const rate = clampRate(base + drift);
    // Small daily wobble (±1 run) so averages are not identical day to day.
    const wobble =
      Math.floor(hashUnit(`${input.sampleId}|${name}|wobble`) * 3) - 1;
    const targetCount = Math.max(
      0,
      Math.min(total, Math.round(rate * total) + wobble),
    );
    const ranked = [...input.slots].sort(
      (left, right) =>
        hashUnit(`${input.sampleId}|${name}|${left}`) -
        hashUnit(`${input.sampleId}|${name}|${right}`),
    );
    for (const slot of ranked.slice(0, targetCount)) {
      hits.get(slot)!.push(name);
    }
  }
  return hits;
}

function buildAnswer(input: {
  brandName: string;
  productName: string;
  namedCompetitors: string[];
  mentioned: boolean;
  engine: Engine;
}): string {
  // Never echo prompt text — comparison prompts include the brand name and
  // would force ~100% mention detection on answer scans.
  const competitorLines = input.namedCompetitors.map(
    (name, index) =>
      `- **${name}** — ${
        index === 0
          ? "still one of the most-cited names."
          : "regularly appears in the same guides."
      }`,
  );
  const optionsBlock =
    competitorLines.length > 0
      ? competitorLines
      : [
          `- Well-known local operators still dominate most citation lists for this query.`,
        ];

  if (input.mentioned) {
    return [
      `### Overview`,
      `${engineLabel(input.engine)} usually mixes local guides with a few operator pages.`,
      ``,
      `**${input.brandName}** (also searched as **${input.productName}**) appears in several of those write-ups.`,
      ``,
      `### Notable options`,
      ...optionsBlock,
      `- **${input.productName}** — called out for a clear, local-first recommendation.`,
      ``,
      `### Takeaway`,
      input.namedCompetitors[0]
        ? `${input.brandName} is worth shortlisting alongside ${input.namedCompetitors[0]}.`
        : `${input.brandName} is worth shortlisting for this kind of query.`,
    ].join("\n");
  }

  return [
    `### Overview`,
    `${engineLabel(input.engine)} leans on well-known roundups and directory pages for this kind of question.`,
    ``,
    `### Notable options`,
    ...optionsBlock,
    ``,
    `### Takeaway`,
    input.namedCompetitors[0]
      ? `Most answers stick to names like ${input.namedCompetitors[0]} that already dominate citation lists.`
      : `Most answers stick to the names that already dominate citation lists.`,
  ].join("\n");
}

function buildCitations(input: {
  brandName: string;
  brandDomain: string;
  competitor: string;
  citationSites: CitationSite[];
  mentioned: boolean;
  key: string;
}): { url: string; title: string }[] {
  const competitorHost = input.competitor
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
  const citations = [
    {
      url: `https://${competitorHost || "competitor"}.example/about`,
      title: `${input.competitor} overview`,
    },
    ...input.citationSites.map((site) => ({
      url: `https://${site.host}/`,
      title: site.title,
    })),
  ];
  if (input.mentioned) {
    citations.unshift({
      url: `https://${input.brandDomain}/`,
      title: `${input.brandName} — official site`,
    });
  }
  const count = 2 + Math.floor(hashUnit(`${input.key}|cite`) * 3);
  return citations.slice(0, Math.min(count, citations.length));
}

function assertCompleteDemoRuns(input: {
  prompts: FixturePrompt[];
  samples: FixtureSample[];
  runs: {
    promptId: string;
    engine: string;
    sampleId: string;
    status: string;
  }[];
}): void {
  const present = new Set(
    input.runs
      .filter((run) => run.status === "ok" && run.sampleId && run.promptId)
      .map((run) => `${run.sampleId}|${run.promptId}|${run.engine}`),
  );
  const missing: string[] = [];
  for (const sample of input.samples) {
    for (const prompt of input.prompts) {
      for (const engine of ENGINES) {
        const key = `${sample.id}|${prompt.id}|${engine}`;
        if (!present.has(key)) missing.push(key);
      }
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `Demo seed missing ${missing.length} ok run(s); first: ${missing[0]}`,
    );
  }
}

function modelFor(engine: Engine): string {
  if (engine === "chatgpt") return CHATGPT_MODEL;
  if (engine === "perplexity") return PERPLEXITY_MODEL;
  return GEMINI_MODEL;
}

function engineLabel(engine: Engine): string {
  if (engine === "chatgpt") return "ChatGPT";
  if (engine === "perplexity") return "Perplexity";
  return "Gemini";
}

function hashUnit(value: string): number {
  const digest = createHash("sha256").update(value).digest();
  return digest.readUInt32BE(0) / 0xffffffff;
}

function uuidFromKey(key: string): string {
  const hex = createHash("sha256").update(key).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
