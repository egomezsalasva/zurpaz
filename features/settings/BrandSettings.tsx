"use client";

import { useActionState, useEffect, useState } from "react";
import {
  addBrandDomainAction,
  addProductNameAction,
  removeBrandDomainAction,
  removeProductNameAction,
  saveCompanySettingsAction,
} from "@/app/actions";
import styles from "@/app/shell/app-chrome.module.css";
import settings from "@/features/settings/settings.module.css";
import { RecurringIcon } from "@/features/shared/icons/RecurringIcon";
import { ConfirmRemoveModal } from "@/features/shared/modal/ConfirmRemoveModal";
import {
  type BrandSettings as Brand,
  brandAliases,
  normalizeHexColor,
} from "@/lib/brand/brand-fields";
import {
  colorForName,
  landscapeEntities,
  otherEntityColors,
  pickDistinctColor,
} from "@/lib/brand/competitors";
import { ENGINE_LOGOS, ENGINE_MODELS } from "@/lib/models";

export { SettingsCompetitors } from "@/features/settings/CompetitorSettings";

export function SettingsBrand({ brand }: { brand: Brand }) {
  return (
    <div className={settings.brandStack}>
      <CompanyEditor brand={brand} />
      <TagEditor
        formId="settings-product-names"
        title="Product names"
        placeholder="Your Product Name"
        items={brand.productNames}
        addAction={addProductNameAction}
        removeAction={removeProductNameAction}
        showEmpty={false}
      />
      <TagEditor
        formId="settings-domains"
        title="Domains"
        description="This is what is used to check citations and links in prompt answers."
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
    <div className={settings.brandStack}>
      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h2 className={settings.cardTitle}>Models</h2>
          <p className={settings.cardCopy}>
            These are the defaults a free user gets. Each question is sent on
            its own, with no conversation history.
          </p>
        </div>
        <div className={settings.cardBody}>
          <div className={settings.nestedCardStack}>
            {ENGINE_MODELS.map((item) => (
              <article key={item.label} className={settings.nestedCard}>
                <div className={settings.modelCardHeader}>
                  <span className={settings.modelLabel}>
                    <img
                      src={ENGINE_LOGOS[item.engine]}
                      alt=""
                      width={18}
                      height={18}
                      className={settings.modelLogo}
                    />
                    {item.label}
                  </span>
                  <span className={settings.modelName}>{item.model}</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function CompanyEditor({ brand }: { brand: Brand }) {
  const [state, action, pending] = useActionState(
    saveCompanySettingsAction,
    null,
  );
  const landscapeNames = landscapeEntities(
    brandAliases(brand),
    brand.competitors,
  ).map((entity) => entity.label);
  const brandLabel =
    brandAliases(brand)[0] ?? (brand.companyName.trim() || "Brand");
  const defaultColor = colorForName(brandLabel, landscapeNames);
  const [companyName, setCompanyName] = useState(brand.companyName);
  const [hex, setHex] = useState(brand.color ?? defaultColor);
  useEffect(() => {
    setCompanyName(brand.companyName);
    setHex(brand.color ?? defaultColor);
  }, [brand.companyName, brand.color, defaultColor]);

  const normalizedHex = normalizeHexColor(hex);
  const savedColor = brand.color;
  const nameDirty = companyName.trim() !== brand.companyName.trim();
  const colorDirty =
    (savedColor === null &&
      normalizedHex !== null &&
      normalizedHex !== defaultColor) ||
    (savedColor !== null && normalizedHex !== savedColor);
  const colorValid =
    normalizedHex !== null || hex.trim() === "" || hex === defaultColor;
  const canSave =
    companyName.trim().length > 0 &&
    (nameDirty || colorDirty) &&
    colorValid &&
    (normalizedHex !== null || !colorDirty);

  const usedColors = otherEntityColors(brand, brandLabel);
  const swatch = normalizedHex ?? defaultColor;

  return (
    <form action={action} className={settings.card}>
      <div className={settings.cardHeader}>
        <h3 className={settings.cardTitle}>Company</h3>
        <p className={settings.cardCopy}>
          This is the name we track in prompt answers, and it is also your
          organization name.
        </p>
      </div>
      <div className={settings.companyRows}>
        <label className={settings.companyRow}>
          <span className={settings.companyRowLabelBlock}>
            <span className={settings.companyRowLabel}>Company name</span>
            {nameDirty ? (
              <span className={settings.companyRowDescription}>
                <span className={settings.companyWarningIcon} aria-hidden>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 14 14"
                    aria-hidden="true"
                  >
                    <path
                      d="M7 1.5 13 12.5H1L7 1.5Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.25"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M7 5.5v3.25M7 10.5h.01"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.25"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                If you rename, past answers stay the same, but past visibility
                metrics are recalculated with the new name. Historical charts
                can change.
              </span>
            ) : null}
          </span>
          <input
            className={settings.companyRowInput}
            name="companyName"
            required
            value={companyName}
            onChange={(event) => setCompanyName(event.target.value)}
            placeholder="Your Company Name"
            aria-label="Company name"
          />
        </label>
        <div className={settings.companyRow}>
          <span className={settings.companyRowLabel}>Company color</span>
          <div className={settings.companyColorRow}>
            <label className={settings.companyColorPickerWrap}>
              <span className={settings.companyColorPickerFace} aria-hidden>
                <span
                  className={settings.companyColorPickerSwatch}
                  style={{ background: swatch }}
                />
              </span>
              <input
                type="color"
                className={settings.companyColorPickerInput}
                value={swatch}
                aria-label="Color picker"
                onInput={(event) => setHex(event.currentTarget.value)}
                onChange={(event) => setHex(event.currentTarget.value)}
              />
            </label>
            <input
              className={settings.companyColorHexInput}
              value={hex}
              onChange={(event) => setHex(event.currentTarget.value)}
              placeholder="#0f8f78"
              aria-label="Color hex"
            />
            <input
              type="hidden"
              name="color"
              value={
                normalizedHex && normalizedHex !== defaultColor
                  ? normalizedHex
                  : ""
              }
            />
            <button
              type="button"
              className={settings.companyColorSuggest}
              onClick={() => {
                setHex(
                  pickDistinctColor(usedColors, [
                    hex,
                    normalizedHex ?? "",
                    defaultColor,
                    savedColor ?? "",
                  ]),
                );
              }}
              aria-label="Another color"
              title="Another color"
            >
              <RecurringIcon />
            </button>
            <button
              type="button"
              className={settings.companyColorReset}
              disabled={savedColor === null && normalizedHex === defaultColor}
              onClick={() => setHex(defaultColor)}
            >
              Reset
            </button>
          </div>
          {hex.trim() && !normalizedHex ? (
            <p className={settings.companyColorError}>
              Enter a valid hex color like #0f8f78.
            </p>
          ) : null}
        </div>
      </div>
      <div className={settings.cardFooter}>
        <p className={settings.cardFooterHint}>See how company info is used</p>
        {state?.error ? (
          <p className={settings.cardFooterError}>{state.error}</p>
        ) : null}
        <button
          type="submit"
          className={settings.cardAction}
          disabled={pending || !canSave}
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

function TagEditor({
  formId,
  title,
  description,
  placeholder,
  items,
  addAction,
  removeAction,
  showEmpty = true,
}: {
  formId: string;
  title?: string;
  description?: string;
  placeholder: string;
  items: string[];
  addAction: (
    previous: { error: string } | null,
    formData: FormData,
  ) => Promise<{ error: string } | null>;
  removeAction: (formData: FormData) => Promise<void>;
  showEmpty?: boolean;
}) {
  const [state, action, pending] = useActionState(addAction, null);
  const [draft, setDraft] = useState("");
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const canSave = draft.trim().length > 0;
  const itemLabel = title?.toLowerCase().replace(/s$/, "") ?? "item";

  return (
    <section className={settings.card}>
      {title ? (
        <div className={settings.cardHeader}>
          <h3 className={settings.cardTitle}>{title}</h3>
          {description ? (
            <p className={settings.cardCopy}>{description}</p>
          ) : null}
        </div>
      ) : null}
      <div className={settings.cardBody}>
        {items.length === 0 ? (
          showEmpty ? (
            <p className={settings.cardEmpty}>None yet.</p>
          ) : null
        ) : (
          <ul className={settings.cardList}>
            {items.map((item) => (
              <li key={item} className={settings.cardListItem}>
                <span>{item}</span>
                <button
                  type="button"
                  className={settings.cardRemove}
                  onClick={() => setPendingRemove(item)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          className={settings.companyRowInput}
          form={formId}
          name="value"
          required
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={placeholder}
          aria-label={title ?? placeholder}
        />
      </div>
      <form
        id={formId}
        action={action}
        className={settings.cardFooter}
        onSubmit={() => {
          setDraft("");
        }}
      >
        {state?.error ? (
          <p className={settings.cardFooterError}>{state.error}</p>
        ) : null}
        <button
          type="submit"
          className={settings.cardAction}
          disabled={pending || !canSave}
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
      {pendingRemove ? (
        <ConfirmRemoveModal
          title={`Are you sure you want to remove this ${itemLabel}?`}
          titleId={`${formId}-remove-confirm`}
          copy={
            <>
              Are you sure you want to remove <strong>{pendingRemove}</strong>?
            </>
          }
          onClose={() => setPendingRemove(null)}
          onConfirm={async () => {
            const formData = new FormData();
            formData.set("value", pendingRemove);
            await removeAction(formData);
          }}
        />
      ) : null}
    </section>
  );
}
