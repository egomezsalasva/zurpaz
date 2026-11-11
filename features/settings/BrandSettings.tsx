"use client";

import { useActionState, useState } from "react";
import {
  addBrandDomainAction,
  addProductNameAction,
  removeBrandDomainAction,
  removeProductNameAction,
  setBrandColorAction,
  setCompanyNameAction,
} from "@/app/actions";
import styles from "@/app/page.module.css";
import { EntityColorModal } from "@/features/settings/EntityColorModal";
import { type BrandSettings as Brand, brandAliases } from "@/lib/brand-fields";
import {
  colorForName,
  landscapeEntities,
  otherEntityColors,
} from "@/lib/competitors";
import { ENGINE_LOGOS, ENGINE_MODELS } from "@/lib/models";

export { SettingsCompetitors } from "@/features/settings/CompetitorSettings";

export function SettingsBrand({ brand }: { brand: Brand }) {
  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        Company and product names are searched in each answer. Domains are
        tracked in the answer and its sources. Changing the company name also
        updates your workspace name.
      </p>
      <CompanyEditor brand={brand} />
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

function CompanyEditor({ brand }: { brand: Brand }) {
  const [state, action, pending] = useActionState(setCompanyNameAction, null);
  const [colorOpen, setColorOpen] = useState(false);
  const landscapeNames = landscapeEntities(
    brandAliases(brand),
    brand.competitors,
  ).map((entity) => entity.label);
  const brandLabel =
    brandAliases(brand)[0] ?? (brand.companyName.trim() || "Brand");
  const defaultColor = colorForName(brandLabel, landscapeNames);
  const swatch = brand.color ?? defaultColor;
  const label = brand.color ?? "Default";

  return (
    <section className={styles.tagSection}>
      <h3>Company name</h3>
      <form action={action} className={styles.tagForm}>
        <input
          name="value"
          required
          defaultValue={brand.companyName}
          placeholder="Your Company Name"
          aria-label="Company name"
        />
        <button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          className={styles.competitorColorTrigger}
          onClick={() => setColorOpen(true)}
        >
          <span
            className={styles.competitorColorDot}
            style={{ background: swatch }}
            aria-hidden
          />
          <span>{label}</span>
        </button>
        {state?.error ? <p className={styles.error}>{state.error}</p> : null}
      </form>
      {colorOpen ? (
        <EntityColorModal
          title={`Color · ${brandLabel}`}
          titleId="brand-color"
          currentColor={brand.color}
          defaultColor={defaultColor}
          usedColors={otherEntityColors(brand, brandLabel)}
          onSave={async (value) => {
            const formData = new FormData();
            formData.set("value", value);
            return setBrandColorAction(null, formData);
          }}
          onClose={() => setColorOpen(false)}
        />
      ) : null}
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
