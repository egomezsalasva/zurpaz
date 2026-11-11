"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import {
  addCompetitorAction,
  addCompetitorAliasAction,
  addCompetitorDomainAction,
  ensureCompetitorBrandColorAction,
  refetchCompetitorBrandColorAction,
  removeCompetitorAction,
  removeCompetitorAliasAction,
  removeCompetitorBrandColorAction,
  removeCompetitorDomainAction,
  selectCompetitorBrandColorAction,
} from "@/app/actions";
import styles from "@/app/page.module.css";
import type { BrandSettings as Brand, Competitor } from "@/lib/brand-fields";

const EDITING_STORAGE_KEY = "zurpaz.editingCompetitor";
const COLOR_ATTEMPTED_KEY = "zurpaz.colorFetchAttempted";

function readStoredEditingName(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(EDITING_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredEditingName(name: string | null): void {
  try {
    if (name) sessionStorage.setItem(EDITING_STORAGE_KEY, name);
    else sessionStorage.removeItem(EDITING_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

function readColorAttempted(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = sessionStorage.getItem(COLOR_ATTEMPTED_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return new Set();
  }
}

function markColorAttempted(name: string): void {
  try {
    const next = readColorAttempted();
    next.add(name);
    sessionStorage.setItem(COLOR_ATTEMPTED_KEY, JSON.stringify([...next]));
  } catch {
    // ignore storage failures
  }
}

export function SettingsCompetitors({ brand }: { brand: Brand }) {
  const [editingName, setEditingNameState] = useState<string | null>(null);
  const [fetchingColorFor, setFetchingColorFor] = useState<string | null>(null);
  const [, startColorTransition] = useTransition();
  const [addState, addAction, addPending] = useActionState(
    addCompetitorAction,
    null,
  );

  useEffect(() => {
    const stored = readStoredEditingName();
    if (stored && brand.competitors.some((item) => item.name === stored)) {
      setEditingNameState(stored);
    }
  }, [brand.competitors]);

  const editingExists =
    editingName !== null &&
    brand.competitors.some((item) => item.name === editingName);

  useEffect(() => {
    if (editingName && !editingExists) {
      setEditingNameState(null);
      writeStoredEditingName(null);
    }
  }, [editingExists, editingName]);

  function setEditingName(name: string | null) {
    setEditingNameState(name);
    writeStoredEditingName(name);
  }

  useEffect(() => {
    if (!editingName) return;
    const competitor = brand.competitors.find(
      (item) => item.name === editingName,
    );
    // Auto-fetch at most once per competitor until the user clicks Fetch again.
    if (!competitor || competitor.domains.length === 0 || competitor.brandColor)
      return;
    if (readColorAttempted().has(competitor.name)) return;
    markColorAttempted(competitor.name);
    setFetchingColorFor(competitor.name);
    startColorTransition(async () => {
      try {
        await ensureCompetitorBrandColorAction(competitor.name);
      } finally {
        setFetchingColorFor((current) =>
          current === competitor.name ? null : current,
        );
      }
    });
  }, [brand.competitors, editingName]);

  function fetchColor(competitorName: string) {
    markColorAttempted(competitorName);
    setFetchingColorFor(competitorName);
    startColorTransition(async () => {
      try {
        await refetchCompetitorBrandColorAction(competitorName);
      } finally {
        setFetchingColorFor((current) =>
          current === competitorName ? null : current,
        );
      }
    });
  }

  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        Competitors are searched in each answer. Add websites and other names so
        aliases count too.
      </p>

      {brand.competitors.length === 0 ? (
        <p className={styles.summary}>None yet.</p>
      ) : (
        <ul className={styles.tagList}>
          {brand.competitors.map((competitor) => {
            const editing = editingName === competitor.name;
            const fetchingColor = fetchingColorFor === competitor.name;
            return (
              <li key={competitor.name} className={styles.competitorCard}>
                <div className={styles.competitorCardTop}>
                  <span className={styles.competitorName}>
                    {competitor.name}
                  </span>
                  <div className={styles.competitorCardActions}>
                    <button
                      type="button"
                      className={styles.tagRemove}
                      onClick={() => {
                        if (editing) {
                          setFetchingColorFor((current) =>
                            current === competitor.name ? null : current,
                          );
                          setEditingName(null);
                          return;
                        }
                        setEditingName(competitor.name);
                      }}
                    >
                      {editing
                        ? "Done"
                        : hasExtras(competitor)
                          ? "Edit"
                          : "Add more info"}
                    </button>
                    <form action={removeCompetitorAction}>
                      <input
                        type="hidden"
                        name="value"
                        value={competitor.name}
                      />
                      <button type="submit" className={styles.tagRemove}>
                        Remove
                      </button>
                    </form>
                  </div>
                </div>
                {!editing && hasExtras(competitor) ? (
                  <div className={styles.competitorExtras}>
                    {competitor.domains.length > 0 ? (
                      <div className={styles.competitorExtrasRow}>
                        {competitor.domains.map((domain) => (
                          <span
                            key={`d-${domain}`}
                            className={styles.competitorChip}
                          >
                            {domain}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {competitor.aliases.length > 0 ? (
                      <div className={styles.competitorExtrasRow}>
                        {competitor.aliases.map((alias) => (
                          <span
                            key={`a-${alias}`}
                            className={styles.competitorChip}
                          >
                            {alias}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {editing ? (
                  <div className={styles.competitorEditBody}>
                    <CompetitorFieldEditor
                      title="Website"
                      placeholder="competitor.com"
                      competitorName={competitor.name}
                      items={competitor.domains}
                      addAction={addCompetitorDomainAction}
                      removeAction={removeCompetitorDomainAction}
                    />
                    <CompetitorFieldEditor
                      title="Also known as"
                      placeholder="Product or other company name"
                      competitorName={competitor.name}
                      items={competitor.aliases}
                      addAction={addCompetitorAliasAction}
                      removeAction={removeCompetitorAliasAction}
                    />
                    <section className={styles.competitorField}>
                      <h3 className={styles.competitorColorTitle}>
                        Company color
                        {competitor.brandColor ? (
                          <span
                            className={styles.competitorSwatch}
                            style={{ background: competitor.brandColor }}
                            aria-hidden
                          />
                        ) : null}
                      </h3>
                      {fetchingColor ? (
                        <p
                          className={styles.competitorColorStatus}
                          aria-live="polite"
                        >
                          Website found · inferring branding color…
                        </p>
                      ) : null}
                      {competitor.brandColorHistory.length > 0 ? (
                        <div
                          className={styles.competitorColorTabs}
                          role="tablist"
                          aria-label="Saved company colors"
                        >
                          {competitor.brandColorHistory.map((color) => {
                            const selected = competitor.brandColor === color;
                            return (
                              <div
                                key={color}
                                className={
                                  selected
                                    ? styles.competitorColorTabActive
                                    : styles.competitorColorTab
                                }
                              >
                                <form action={selectCompetitorBrandColorAction}>
                                  <input
                                    type="hidden"
                                    name="competitor"
                                    value={competitor.name}
                                  />
                                  <input
                                    type="hidden"
                                    name="value"
                                    value={color}
                                  />
                                  <button
                                    type="submit"
                                    className={styles.competitorColorTabPick}
                                    title={color}
                                    disabled={fetchingColor}
                                  >
                                    <span
                                      className={styles.competitorSwatch}
                                      style={{ background: color }}
                                      aria-hidden
                                    />
                                    {color}
                                  </button>
                                </form>
                                <form action={removeCompetitorBrandColorAction}>
                                  <input
                                    type="hidden"
                                    name="competitor"
                                    value={competitor.name}
                                  />
                                  <input
                                    type="hidden"
                                    name="value"
                                    value={color}
                                  />
                                  <button
                                    type="submit"
                                    className={styles.competitorColorTabRemove}
                                    aria-label={`Remove ${color}`}
                                    title="Remove"
                                    disabled={fetchingColor}
                                  >
                                    ×
                                  </button>
                                </form>
                              </div>
                            );
                          })}
                        </div>
                      ) : !fetchingColor ? (
                        <p className={styles.summary}>
                          {competitor.domains.length > 0
                            ? "No usable color found — charts use the default palette. Click Fetch to try again."
                            : "Add a website to infer a color."}
                        </p>
                      ) : null}
                      {competitor.domains.length > 0 ? (
                        <button
                          type="button"
                          className={styles.tagRemove}
                          disabled={fetchingColor}
                          onClick={() => fetchColor(competitor.name)}
                        >
                          {fetchingColor
                            ? "Fetching…"
                            : competitor.brandColorHistory.length > 0
                              ? "Fetch another"
                              : "Fetch"}
                        </button>
                      ) : null}
                    </section>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <form action={addAction} className={styles.tagForm}>
        <input
          name="value"
          required
          placeholder="Your Competitor Name"
          aria-label="Competitor name"
        />
        <button type="submit" disabled={addPending}>
          {addPending ? "Adding…" : "Add"}
        </button>
        {addState?.error ? (
          <p className={styles.error}>{addState.error}</p>
        ) : null}
      </form>
    </div>
  );
}

function CompetitorFieldEditor({
  title,
  placeholder,
  competitorName,
  items,
  addAction,
  removeAction,
}: {
  title: string;
  placeholder: string;
  competitorName: string;
  items: string[];
  addAction: (
    previous: { error: string } | null,
    formData: FormData,
  ) => Promise<{ error: string } | null>;
  removeAction: (formData: FormData) => Promise<void>;
}) {
  const [state, action, pending] = useActionState(addAction, null);

  return (
    <section className={styles.competitorField}>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className={styles.summary}>None yet.</p>
      ) : (
        <ul className={styles.competitorFieldList}>
          {items.map((item) => (
            <li key={item} className={styles.competitorFieldRow}>
              <span>{item}</span>
              <form action={removeAction}>
                <input type="hidden" name="competitor" value={competitorName} />
                <input type="hidden" name="value" value={item} />
                <button type="submit" className={styles.tagRemove}>
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form action={action} className={styles.tagForm}>
        <input type="hidden" name="competitor" value={competitorName} />
        <input name="value" required placeholder={placeholder} />
        <button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add"}
        </button>
        {state?.error ? <p className={styles.error}>{state.error}</p> : null}
      </form>
    </section>
  );
}

function hasExtras(competitor: Competitor): boolean {
  return competitor.domains.length > 0 || competitor.aliases.length > 0;
}
