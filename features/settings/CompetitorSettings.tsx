"use client";

import { useActionState, useEffect, useState } from "react";
import {
  addCompetitorAction,
  addCompetitorAliasAction,
  addCompetitorDomainAction,
  removeCompetitorAction,
  removeCompetitorAliasAction,
  removeCompetitorDomainAction,
  setCompetitorColorAction,
} from "@/app/actions";
import styles from "@/app/shell/app-chrome.module.css";
import { EntityColorModal } from "@/features/settings/EntityColorModal";
import { ExternalLinkIcon } from "@/features/shared/icons/ExternalLinkIcon";
import { ConfirmRemoveModal } from "@/features/shared/modal/ConfirmRemoveModal";
import {
  type BrandSettings as Brand,
  brandAliases,
  type Competitor,
} from "@/lib/brand/brand-fields";
import {
  colorForName,
  landscapeEntities,
  otherEntityColors,
} from "@/lib/brand/competitors";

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
  const [colorTarget, setColorTarget] = useState<Competitor | null>(null);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [addState, addAction, addPending] = useActionState(
    addCompetitorAction,
    null,
  );
  const landscapeNames = landscapeEntities(
    brandAliases(brand),
    brand.competitors,
  ).map((entity) => entity.label);

  useEffect(() => {
    const stored = readStoredEditingName();
    if (stored && brand.competitors.some((item) => item.name === stored)) {
      setEditingNameState(stored);
    }
  }, [brand.competitors]);

  useEffect(() => {
    if (!colorTarget) return;
    const next = brand.competitors.find(
      (item) => item.name === colorTarget.name,
    );
    if (!next) {
      setColorTarget(null);
      return;
    }
    if (next !== colorTarget) setColorTarget(next);
  }, [brand.competitors, colorTarget]);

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
            const defaultColor = colorForName(competitor.name, landscapeNames);
            const swatch = competitor.color ?? defaultColor;
            const label = competitor.color ?? "Default";
            return (
              <li key={competitor.name} className={styles.competitorCard}>
                <div className={styles.competitorCardTop}>
                  <span className={styles.competitorName}>
                    <span
                      className={styles.competitorColorDot}
                      style={{ background: swatch }}
                      aria-hidden
                    />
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
                    <button
                      type="button"
                      className={styles.tagRemove}
                      onClick={() => setPendingRemove(competitor.name)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                {!editing && hasExtras(competitor) ? (
                  <div className={styles.competitorExtras}>
                    {competitor.domains.length > 0 ? (
                      <div className={styles.competitorExtrasRow}>
                        {competitor.domains.map((domain) => (
                          <a
                            key={`d-${domain}`}
                            href={domainHref(domain)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.competitorChip}
                            aria-label={`Open ${domain}`}
                          >
                            {domain}
                            <ExternalLinkIcon size={12} />
                          </a>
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
                      externalLinks
                    />
                    <CompetitorFieldEditor
                      title="Also known as"
                      placeholder="Product or other company name"
                      competitorName={competitor.name}
                      items={competitor.aliases}
                      addAction={addCompetitorAliasAction}
                      removeAction={removeCompetitorAliasAction}
                    />
                    <button
                      type="button"
                      className={styles.competitorColorTrigger}
                      onClick={() => setColorTarget(competitor)}
                    >
                      <span
                        className={styles.competitorColorDot}
                        style={{ background: swatch }}
                        aria-hidden
                      />
                      <span>{label}</span>
                    </button>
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

      {colorTarget ? (
        <EntityColorModal
          key={colorTarget.name}
          title={`Color · ${colorTarget.name}`}
          titleId={`competitor-color-${colorTarget.name}`}
          currentColor={colorTarget.color}
          defaultColor={colorForName(colorTarget.name, landscapeNames)}
          usedColors={otherEntityColors(brand, colorTarget.name)}
          onSave={async (value) => {
            const formData = new FormData();
            formData.set("competitor", colorTarget.name);
            formData.set("value", value);
            return setCompetitorColorAction(null, formData);
          }}
          onClose={() => setColorTarget(null)}
        />
      ) : null}

      {pendingRemove ? (
        <ConfirmRemoveModal
          title="Are you sure you want to remove this competitor?"
          titleId="competitor-remove-confirm"
          copy={
            <>
              Are you sure you want to remove <strong>{pendingRemove}</strong>{" "}
              from your competitor list?
            </>
          }
          onClose={() => setPendingRemove(null)}
          onConfirm={async () => {
            const formData = new FormData();
            formData.set("value", pendingRemove);
            await removeCompetitorAction(formData);
            if (editingName === pendingRemove) setEditingName(null);
          }}
        />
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
  externalLinks = false,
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
  externalLinks?: boolean;
}) {
  const [state, action, pending] = useActionState(addAction, null);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);

  return (
    <section className={styles.competitorField}>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className={styles.summary}>None yet.</p>
      ) : (
        <ul className={styles.competitorFieldList}>
          {items.map((item) => (
            <li key={item} className={styles.competitorFieldRow}>
              <span className={styles.competitorFieldLabel}>
                {item}
                {externalLinks ? (
                  <a
                    href={domainHref(item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.competitorDomainLink}
                    aria-label={`Open ${item}`}
                  >
                    <ExternalLinkIcon size={14} />
                  </a>
                ) : null}
              </span>
              <button
                type="button"
                className={styles.tagRemove}
                onClick={() => setPendingRemove(item)}
              >
                Remove
              </button>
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
      {pendingRemove ? (
        <ConfirmRemoveModal
          title="Are you sure you want to remove this?"
          titleId={`competitor-field-remove-${title.replace(/\s+/g, "-").toLowerCase()}`}
          copy={
            <>
              Are you sure you want to remove <strong>{pendingRemove}</strong>{" "}
              from {competitorName}?
            </>
          }
          onClose={() => setPendingRemove(null)}
          onConfirm={async () => {
            const formData = new FormData();
            formData.set("competitor", competitorName);
            formData.set("value", pendingRemove);
            await removeAction(formData);
          }}
        />
      ) : null}
    </section>
  );
}

function domainHref(domain: string): string {
  return `https://${domain}`;
}

function hasExtras(competitor: Competitor): boolean {
  return competitor.domains.length > 0 || competitor.aliases.length > 0;
}
