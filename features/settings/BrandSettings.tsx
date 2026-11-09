"use client";

import { useActionState } from "react";
import {
  addBrandDomainAction,
  addCompetitorAction,
  addProductNameAction,
  removeBrandDomainAction,
  removeCompetitorAction,
  removeProductNameAction,
  setCompanyNameAction,
} from "@/app/actions";
import type { BrandSettings as Brand } from "@/lib/brand-fields";
import { ENGINE_LOGOS, ENGINE_MODELS } from "@/lib/models";
import styles from "@/app/page.module.css";

export function SettingsBrand({ brand }: { brand: Brand }) {
  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        Company and product names are searched in each answer. Domains are
        tracked in the answer and its sources. Changing the company name also
        updates your workspace name.
      </p>
      <CompanyEditor value={brand.companyName} />
      <TagEditor
        title="Product names"
        placeholder="Your Product Name"
        items={brand.productNames}
        addAction={addProductNameAction}
        removeAction={removeProductNameAction}
      />
      <TagEditor
        title="Domains"
        placeholder="yourdomain.com"
        items={brand.domains}
        addAction={addBrandDomainAction}
        removeAction={removeBrandDomainAction}
      />
    </div>
  );
}

export function SettingsModels() {
  return (
    <section className={styles.tagSection}>
      <p className={styles.summary}>
        These are the defaults a free user gets. Each question is sent on its
        own, with no conversation history.
      </p>
      <ul className={styles.tagList}>
        {ENGINE_MODELS.map((item) => (
          <li key={item.label} className={styles.tagRow}>
            <span className={styles.modelLabel}>
              <img
                src={ENGINE_LOGOS[item.engine]}
                alt=""
                width={18}
                height={18}
                className={styles.modelLogo}
              />
              {item.label}
            </span>
            <span className={styles.modelName}>{item.model}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SettingsCompetitors({ brand }: { brand: Brand }) {
  return (
    <div className={styles.stack}>
      <p className={styles.summary}>Competitors are searched in each answer.</p>
      <TagEditor
        placeholder="Your Competitor Name"
        items={brand.competitors}
        addAction={addCompetitorAction}
        removeAction={removeCompetitorAction}
      />
    </div>
  );
}

function CompanyEditor({ value }: { value: string }) {
  const [state, action, pending] = useActionState(setCompanyNameAction, null);

  return (
    <section className={styles.tagSection}>
      <h3>Company name</h3>
      <form action={action} className={styles.tagForm}>
        <input
          name="value"
          required
          defaultValue={value}
          placeholder="Your Company Name"
          aria-label="Company name"
        />
        <button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        {state?.error ? <p className={styles.error}>{state.error}</p> : null}
      </form>
    </section>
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
