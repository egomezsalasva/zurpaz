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
import { Modal } from "@/features/shared/modal/Modal";
import shared from "@/features/shared/shared.module.css";
import type { BrandSettings as Brand, Competitor } from "@/lib/brand-fields";

export function SettingsCompetitors({ brand }: { brand: Brand }) {
  const [editingName, setEditingName] = useState<string | null>(null);
  const [addState, addAction, addPending] = useActionState(
    addCompetitorAction,
    null,
  );
  const editing =
    editingName === null
      ? null
      : (brand.competitors.find((item) => item.name === editingName) ?? null);

  useEffect(() => {
    if (editingName && !editing) setEditingName(null);
  }, [editing, editingName]);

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
          {brand.competitors.map((competitor) => (
            <li key={competitor.name} className={styles.competitorCard}>
              <div className={styles.competitorCardTop}>
                <span className={styles.competitorName}>{competitor.name}</span>
                <div className={styles.competitorCardActions}>
                  <button
                    type="button"
                    className={styles.tagRemove}
                    onClick={() => setEditingName(competitor.name)}
                  >
                    {hasExtras(competitor) ? "Edit info" : "Add more info"}
                  </button>
                  <form action={removeCompetitorAction}>
                    <input type="hidden" name="value" value={competitor.name} />
                    <button type="submit" className={styles.tagRemove}>
                      Remove
                    </button>
                  </form>
                </div>
              </div>
              {hasExtras(competitor) ? (
                <div className={styles.competitorExtras}>
                  {competitor.domains.map((domain) => (
                    <span key={`d-${domain}`} className={styles.competitorChip}>
                      {domain}
                    </span>
                  ))}
                  {competitor.aliases.map((alias) => (
                    <span key={`a-${alias}`} className={styles.competitorChip}>
                      {alias}
                    </span>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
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

      {editing ? (
        <Modal
          title={editing.name}
          titleId="competitor-info-title"
          copy="Websites are stored for reference. Also known as names are searched in answers."
          onClose={() => setEditingName(null)}
          actions={
            <button
              type="button"
              className={shared.modalPrimary}
              onClick={() => setEditingName(null)}
            >
              Done
            </button>
          }
        >
          <div className={styles.competitorModalBody}>
            <CompetitorFieldEditor
              title="Website"
              placeholder="competitor.com"
              competitorName={editing.name}
              items={editing.domains}
              addAction={addCompetitorDomainAction}
              removeAction={removeCompetitorDomainAction}
            />
            <CompetitorFieldEditor
              title="Also known as"
              placeholder="Product or other company name"
              competitorName={editing.name}
              items={editing.aliases}
              addAction={addCompetitorAliasAction}
              removeAction={removeCompetitorAliasAction}
            />
          </div>
        </Modal>
      ) : null}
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
    <section className={styles.tagSection}>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className={styles.summary}>None yet.</p>
      ) : (
        <ul className={styles.tagList}>
          {items.map((item) => (
            <li key={item} className={styles.tagRow}>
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
