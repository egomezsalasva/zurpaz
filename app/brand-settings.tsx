"use client";

import { useActionState, useState } from "react";
import {
  addBrandDomainAction,
  addBrandNameAction,
  addCompetitorAction,
  removeBrandDomainAction,
  removeBrandNameAction,
  removeCompetitorAction,
} from "@/app/actions";
import type { BrandSettings as Brand } from "@/lib/brand-fields";
import { ENGINE_MODELS } from "@/lib/models";
import styles from "./page.module.css";

const SETTINGS_TABS = [
  { id: "brand", label: "Brand" },
  { id: "models", label: "Models" },
  { id: "competitors", label: "Competitors" },
] as const;

type SettingsTabId = (typeof SETTINGS_TABS)[number]["id"];

export function BrandSettings({ brand }: { brand: Brand }) {
  const [tab, setTab] = useState<SettingsTabId>("brand");

  return (
    <>
      <div
        className={`${styles.tabList} ${styles.subTabList}`}
        role="tablist"
        aria-label="Settings"
      >
        {SETTINGS_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className={styles.subTabPanel} hidden={tab !== "brand"}>
        <div className={styles.stack}>
          <p className={styles.summary}>
            Names are searched in each answer. Domains are tracked in the answer
            and its sources.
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
      </div>
      <div className={styles.subTabPanel} hidden={tab !== "models"}>
        <section className={styles.tagSection}>
          <p className={styles.summary}>
            These are the defaults a free user gets. Each question is sent on
            its own, with no conversation history.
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
      </div>
      <div className={styles.subTabPanel} hidden={tab !== "competitors"}>
        <div className={styles.stack}>
          <p className={styles.summary}>
            Competitors are searched in each answer.
          </p>
          <TagEditor
            placeholder="Notabene"
            items={brand.competitors}
            addAction={addCompetitorAction}
            removeAction={removeCompetitorAction}
          />
        </div>
      </div>
    </>
  );
}

function TagEditor({
  title,
  placeholder,
  items,
  addAction,
  removeAction,
}: {
  title?: string;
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
      {title ? <h3>{title}</h3> : null}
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
