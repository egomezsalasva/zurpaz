import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  type RecommendationEventRow,
  recommendationEvents,
} from "@/lib/db/schema";
import type { RecommendationEvent } from "@/lib/recommendations/recommendation-event-fields";
import { withWorkspace } from "@/lib/workspace/workspace";

export type {
  EventImpact,
  EventImpactWindow,
  RecommendationEvent,
} from "@/lib/recommendations/recommendation-event-fields";
export { eventImpact } from "@/lib/recommendations/recommendation-event-impact";

export async function readRecommendationEvents(): Promise<
  RecommendationEvent[]
> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(recommendationEvents)
      .where(eq(recommendationEvents.workspaceId, workspace.id))
      .orderBy(
        desc(recommendationEvents.occurredAt),
        desc(recommendationEvents.createdAt),
      );
    return rows.map(toEvent);
  });
}

export async function createRecommendationEvent(input: {
  title: string;
  note?: string;
  occurredAt: string;
  promptIds?: string[];
}): Promise<RecommendationEvent> {
  return withWorkspace(async ({ workspace }) => {
    const title = requireTitle(input.title);
    const occurredAt = requireOccurredAt(input.occurredAt);
    const note = (input.note ?? "").trim();
    const promptIds = normalizePromptIds(input.promptIds);
    const now = new Date();
    const db = getDb();
    const inserted = await db
      .insert(recommendationEvents)
      .values({
        id: randomUUID(),
        workspaceId: workspace.id,
        title,
        note,
        occurredAt: new Date(occurredAt),
        promptIds,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return toEvent(inserted[0]!);
  });
}

export async function updateRecommendationEvent(input: {
  id: string;
  title: string;
  note?: string;
  occurredAt: string;
  promptIds?: string[];
}): Promise<RecommendationEvent> {
  return withWorkspace(async ({ workspace }) => {
    const id = input.id.trim();
    if (!id) throw new Error("Event id is required.");
    const title = requireTitle(input.title);
    const occurredAt = requireOccurredAt(input.occurredAt);
    const note = (input.note ?? "").trim();
    const promptIds = normalizePromptIds(input.promptIds);
    const db = getDb();
    const updated = await db
      .update(recommendationEvents)
      .set({
        title,
        note,
        occurredAt: new Date(occurredAt),
        promptIds,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(recommendationEvents.id, id),
          eq(recommendationEvents.workspaceId, workspace.id),
        ),
      )
      .returning();
    if (!updated[0]) throw new Error("That event no longer exists.");
    return toEvent(updated[0]);
  });
}

export async function deleteRecommendationEvent(id: string): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const eventId = id.trim();
    if (!eventId) throw new Error("Event id is required.");
    const db = getDb();
    const deleted = await db
      .delete(recommendationEvents)
      .where(
        and(
          eq(recommendationEvents.id, eventId),
          eq(recommendationEvents.workspaceId, workspace.id),
        ),
      )
      .returning({ id: recommendationEvents.id });
    if (!deleted[0]) throw new Error("That event no longer exists.");
  });
}

function toEvent(row: RecommendationEventRow): RecommendationEvent {
  return {
    id: row.id,
    title: row.title,
    note: row.note,
    occurredAt: row.occurredAt.toISOString(),
    promptIds: Array.isArray(row.promptIds)
      ? row.promptIds.filter((id): id is string => typeof id === "string")
      : [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function requireTitle(value: string): string {
  const title = value.trim();
  if (!title) throw new Error("Title is required.");
  if (title.length > 200) throw new Error("Title is too long.");
  return title;
}

function requireOccurredAt(value: string): string {
  const raw = value.trim();
  if (!raw) throw new Error("Date is required.");
  // Accept YYYY-MM-DD from date inputs as noon UTC to avoid day boundary flips.
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00.000Z` : raw;
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) throw new Error("Date is invalid.");
  return new Date(time).toISOString();
}

function normalizePromptIds(value: string[] | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of value) {
    const id = item.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}
