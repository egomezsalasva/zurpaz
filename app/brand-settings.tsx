"use client";

import { useActionState } from "react";
import {
  addBrandDomainAction,
  addBrandNameAction,
  removeBrandDomainAction,
  removeBrandNameAction,
} from "@/app/actions";
import type { BrandSettings as Brand } from "@/lib/brand-fields";
import { ENGINE_MODELS } from "@/lib/models";
import styles from "./page.module.css";

export function BrandSettings({ brand }: { brand: Brand }) {
  return (
    <div className={styles.stack}>
      <div>
        <h2>Settings</h2>
      </div>
      <section className={styles.tagSection}>
        <h3>Models</h3>
        <p className={styles.summary}>
          These are the defaults a free user gets. Each question is sent on its
          own, with no conversation history.
        </p>
        <ul className={styles.tagList}>
          {ENGINE_MODELS.map((item) => (
            <li key={item.label} className={styles.tagRow}>
              <span>{item.label}</span>
              <span className={styles.modelName}>{item.model}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className={styles.summary}>
        Names are searched in each answer. Domains are tracked in the answer and
        its sources.
      </p>
      <TagEditor
        title="Names"
        placeholder="21 Analytics"
        items={brand.names}
        addAction={addBrandNameAction}
        removeAction={removeBrandNameAction}
      />
      <TagEditor
        title="Domains"
        placeholder="21analytics.ch"
        items={brand.domains}
        addAction={addBrandDomainAction}
        removeAction={removeBrandDomainAction}
      />
    </div>
  );
}

function TagEditor({
  title,
  placeholder,
  items,
  addAction,
  removeAction,
}: {
  title: string;
  placeholder: string;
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
        <input name="value" required placeholder={placeholder} />
        <button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add"}
        </button>
        {state?.error ? <p className={styles.error}>{state.error}</p> : null}
      </form>
    </section>
  );
}
