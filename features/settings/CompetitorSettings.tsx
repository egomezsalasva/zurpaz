"use client";

import { useActionState, useEffect, useState } from "react";
import {
  addCompetitorAction,
  addCompetitorAliasAction,
  addCompetitorDomainAction,
  removeCompetitorAction,
  removeCompetitorAliasAction,
  removeCompetitorDomainAction,
} from "@/app/actions";
import styles from "@/app/page.module.css";
import type { BrandSettings as Brand, Competitor } from "@/lib/brand-fields";

const EDITING_STORAGE_KEY = "zurpaz.editingCompetitor";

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

export function SettingsCompetitors({ brand }: { brand: Brand }) {
  const [editingName, setEditingNameState] = useState<string | null>(null);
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
                      onClick={() =>
                        setEditingName(editing ? null : competitor.name)
                      }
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
