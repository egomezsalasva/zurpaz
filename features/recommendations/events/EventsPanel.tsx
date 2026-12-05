"use client";

import { useMemo, useState } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import reco from "@/features/recommendations/recommendations.module.css";
import { formatDate } from "@/features/shared/dates/date-format";
import { Modal } from "@/features/shared/modal/Modal";
import shared from "@/features/shared/shared.module.css";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import type {
  EventImpact,
  RecommendationEvent,
} from "@/lib/recommendations/recommendation-event-fields";
import { eventImpact } from "@/lib/recommendations/recommendation-event-impact";
import type { Run } from "@/lib/runs/run-fields";

export function EventsPanel({
  initialEvents,
  prompts,
  runs,
}: {
  initialEvents: RecommendationEvent[];
  prompts: Prompt[];
  runs: Run[];
}) {
  const [events, setEvents] = useState(initialEvents);
  const [serverEvents, setServerEvents] = useState(initialEvents);
  if (initialEvents !== serverEvents) {
    setServerEvents(initialEvents);
    setEvents(initialEvents);
  }

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecommendationEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const promptById = useMemo(() => {
    const map = new Map<string, Prompt>();
    for (const prompt of prompts) map.set(prompt.id, prompt);
    return map;
  }, [prompts]);

  function openCreate() {
    setEditing(null);
    setError("");
    setFormOpen(true);
  }

  function openEdit(event: RecommendationEvent) {
    setEditing(event);
    setError("");
    setFormOpen(true);
  }

  async function saveEvent(input: {
    title: string;
    note: string;
    occurredAt: string;
    promptIds: string[];
  }) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/recommendations/events", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing ? { id: editing.id, ...input } : input),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(readError(payload));
      }
      const event = readEvent(payload);
      if (!event) throw new Error("Could not save the event.");
      setEvents((current) => {
        const next = editing
          ? current.map((item) => (item.id === event.id ? event : item))
          : [event, ...current];
        return [...next].sort((left, right) =>
          right.occurredAt.localeCompare(left.occurredAt),
        );
      });
      setFormOpen(false);
      setEditing(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the event.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeEvent(id: string) {
    setDeletingId(id);
    setError("");
    try {
      const response = await fetch(
        `/api/recommendations/events?id=${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(readError(payload));
      setEvents((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete the event.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className={styles.stack}>
      <div className={reco.recoTabActions}>
        <button
          type="button"
          className={`${styles.runButton} ${reco.recoTabActionControl} ${reco.recoTabActionPrimary}`}
          onClick={openCreate}
        >
          Add event
        </button>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}

      {events.length === 0 ? (
        <p className={styles.summary}>No events yet.</p>
      ) : (
        <ul className={reco.recoSourceList}>
          {events.map((event) => {
            const impact = eventImpact(runs, event);
            return (
              <li key={event.id} className={reco.recoSourceRow}>
                <div className={reco.recoSourceMain}>
                  <div className={reco.recoSourceIdentity}>
                    <strong>{event.title}</strong>
                    <span
                      className={reco.recoOriginBadge}
                      suppressHydrationWarning
                    >
                      {formatDate(event.occurredAt)}
                    </span>
                  </div>
                  <div className={reco.eventImpact}>
                    <ImpactBadge impact={impact} />
                  </div>
                </div>
                {event.note ? (
                  <p className={reco.recoSourceTitle}>{event.note}</p>
                ) : null}
                <div className={reco.eventPromptsBlock}>
                  <p className={reco.eventPromptsLabel}>Prompts</p>
                  <PromptChips
                    promptIds={event.promptIds}
                    promptById={promptById}
                  />
                </div>
                <div className={reco.eventMetaRow}>
                  <p className={reco.eventImpactDetail}>
                    Before {impact.before.share} ({impact.before.sampleCount}{" "}
                    {impact.before.sampleCount === 1 ? "run" : "runs"}) → After{" "}
                    {impact.after.share} ({impact.after.sampleCount}{" "}
                    {impact.after.sampleCount === 1 ? "run" : "runs"})
                  </p>
                  <div className={reco.eventActions}>
                    <button
                      type="button"
                      className={reco.recoTaskButton}
                      onClick={() => openEdit(event)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={reco.recoTaskButton}
                      disabled={deletingId === event.id}
                      onClick={() => void removeEvent(event.id)}
                    >
                      {deletingId === event.id ? "Deleting…" : "Delete"}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {formOpen ? (
        <EventFormModal
          key={editing?.id ?? "new"}
          initial={editing}
          prompts={prompts}
          busy={busy}
          error={error}
          onClose={() => {
            if (busy) return;
            setFormOpen(false);
            setEditing(null);
            setError("");
          }}
          onSave={saveEvent}
        />
      ) : null}
    </div>
  );
}

function ImpactBadge({ impact }: { impact: EventImpact }) {
  if (impact.deltaPp === null) {
    return <span className={reco.eventDeltaMuted}>Not enough runs</span>;
  }
  const positive = impact.deltaPp > 0;
  const negative = impact.deltaPp < 0;
  const label =
    impact.deltaPp === 0
      ? "0 pp"
      : `${positive ? "+" : ""}${impact.deltaPp} pp`;
  return (
    <span
      className={
        positive
          ? reco.eventDeltaUp
          : negative
            ? reco.eventDeltaDown
            : reco.eventDeltaMuted
      }
    >
      {label}
    </span>
  );
}

function PromptChips({
  promptIds,
  promptById,
}: {
  promptIds: string[];
  promptById: Map<string, Prompt>;
}) {
  if (promptIds.length === 0) {
    return <p className={reco.eventPromptAll}>All prompts</p>;
  }
  return (
    <ul className={reco.eventPromptChips}>
      {promptIds.map((id) => {
        const prompt = promptById.get(id);
        const text = prompt?.text ?? "Deleted prompt";
        return (
          <li key={id} className={reco.eventPromptChip}>
            {text}
          </li>
        );
      })}
    </ul>
  );
}

function EventFormModal({
  initial,
  prompts,
  busy,
  error,
  onClose,
  onSave,
}: {
  initial: RecommendationEvent | null;
  prompts: Prompt[];
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (input: {
    title: string;
    note: string;
    occurredAt: string;
    promptIds: string[];
  }) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [occurredAt, setOccurredAt] = useState(
    initial
      ? toDateInput(initial.occurredAt)
      : toDateInput(new Date().toISOString()),
  );
  const [promptIds, setPromptIds] = useState<string[]>(
    initial?.promptIds ?? [],
  );

  const activePrompts = prompts.filter((prompt) => prompt.active);

  function togglePrompt(id: string) {
    setPromptIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  return (
    <Modal
      title={initial ? "Edit event" : "Add event"}
      titleId="recommendation-event-title"
      onClose={onClose}
      closeDisabled={busy}
      actions={
        <>
          <button
            type="button"
            className={shared.modalSecondary}
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={shared.modalPrimary}
            disabled={busy || !title.trim() || !occurredAt}
            onClick={() =>
              void onSave({
                title,
                note,
                occurredAt,
                promptIds,
              })
            }
          >
            {busy ? "Saving…" : initial ? "Save" : "Add event"}
          </button>
        </>
      }
    >
      <div className={reco.eventForm}>
        <label className={reco.eventField}>
          <span>Title</span>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={200}
            disabled={busy}
            placeholder="Updated pricing FAQ"
          />
        </label>
        <label className={reco.eventField}>
          <span>Date</span>
          <input
            type="date"
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
            disabled={busy}
          />
        </label>
        <label className={reco.eventField}>
          <span>Note</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            disabled={busy}
            placeholder="What changed and why"
          />
        </label>
        <fieldset className={reco.eventFieldset} disabled={busy}>
          <legend>Related prompts</legend>
          <p className={reco.eventFieldHint}>
            Leave empty to measure all prompts. Visibility averages all runs
            before this date vs all runs on/after it.
          </p>
          {activePrompts.length === 0 ? (
            <p className={styles.summary}>No active prompts.</p>
          ) : (
            <div className={reco.eventPromptPicker}>
              {activePrompts.map((prompt) => {
                const checked = promptIds.includes(prompt.id);
                return (
                  <label key={prompt.id} className={reco.eventPromptOption}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePrompt(prompt.id)}
                    />
                    <span>{prompt.text}</span>
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>
        {error ? <p className={styles.error}>{error}</p> : null}
      </div>
    </Modal>
  );
}

function toDateInput(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function readError(payload: unknown): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string" &&
    payload.error
  ) {
    return payload.error;
  }
  return "Request failed.";
}

function readEvent(payload: unknown): RecommendationEvent | null {
  if (typeof payload !== "object" || payload === null) return null;
  if (!("event" in payload)) return null;
  const event = payload.event;
  if (typeof event !== "object" || event === null) return null;
  const record = event as Record<string, unknown>;
  if (
    typeof record.id !== "string" ||
    typeof record.title !== "string" ||
    typeof record.note !== "string" ||
    typeof record.occurredAt !== "string" ||
    typeof record.createdAt !== "string" ||
    typeof record.updatedAt !== "string" ||
    !Array.isArray(record.promptIds)
  ) {
    return null;
  }
  return {
    id: record.id,
    title: record.title,
    note: record.note,
    occurredAt: record.occurredAt,
    promptIds: record.promptIds.filter(
      (item): item is string => typeof item === "string",
    ),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
