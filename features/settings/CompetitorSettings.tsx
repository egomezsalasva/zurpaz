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
import settings from "@/features/settings/settings.module.css";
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
  const [draft, setDraft] = useState("");
  const [addState, addAction, addPending] = useActionState(
    addCompetitorAction,
    null,
  );
  const landscapeNames = landscapeEntities(
    brandAliases(brand),
    brand.competitors,
  ).map((entity) => entity.label);
  const canAdd = draft.trim().length > 0;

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
    <div className={settings.brandStack}>
      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h2 className={settings.cardTitle}>Competitors</h2>
          <p className={settings.cardCopy}>
            Competitors are searched in each answer. Add websites and other
            names so aliases count too.
          </p>
        </div>

        <div className={settings.cardBody}>
          {brand.competitors.length === 0 ? (
            <p className={settings.cardEmpty}>None yet.</p>
          ) : (
            <div className={settings.nestedCardStack}>
              {brand.competitors.map((competitor) => {
                const editing = editingName === competitor.name;
                const defaultColor = colorForName(
                  competitor.name,
                  landscapeNames,
                );
                const swatch = competitor.color ?? defaultColor;
                const label = competitor.color ?? "Default";
                return (
                  <article
                    key={competitor.name}
                    className={settings.nestedCard}
                  >
                    <div className={settings.competitorCardHeader}>
                      <h3
                        className={`${settings.nestedCardTitle} ${settings.competitorTitle}`}
                      >
                        <span
                          className={settings.competitorColorDot}
                          style={{ background: swatch }}
                          aria-hidden
                        />
                        {competitor.name}
                      </h3>
                      {!editing && hasExtras(competitor) ? (
                        <div className={settings.competitorChipRow}>
                          {competitor.domains.map((domain) => (
                            <a
                              key={`d-${domain}`}
                              href={domainHref(domain)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={settings.competitorChip}
                              aria-label={`Open ${domain}`}
                            >
                              {domain}
                              <ExternalLinkIcon size={12} />
                            </a>
                          ))}
                          {competitor.aliases.map((alias) => (
                            <span
                              key={`a-${alias}`}
                              className={settings.competitorChip}
                            >
                              {alias}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    {editing ? (
                      <div className={settings.nestedCardBody}>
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
                          className={settings.competitorColorTrigger}
                          onClick={() => setColorTarget(competitor)}
                        >
                          <span
                            className={settings.competitorColorDot}
                            style={{ background: swatch }}
                            aria-hidden
                          />
                          <span>{label}</span>
                        </button>
                      </div>
                    ) : null}

                    <div className={settings.nestedCardFooter}>
                      <button
                        type="button"
                        className={settings.cardRemove}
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
                        className={settings.cardRemove}
                        onClick={() => setPendingRemove(competitor.name)}
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <input
            className={settings.companyRowInput}
            form="settings-add-competitor"
            name="value"
            required
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Your Competitor Name"
            aria-label="Competitor name"
          />
        </div>

        <form
          id="settings-add-competitor"
          action={addAction}
          className={settings.cardFooter}
          onSubmit={() => setDraft("")}
        >
          {addState?.error ? (
            <p className={settings.cardFooterError}>{addState.error}</p>
          ) : null}
          <button
            type="submit"
            className={settings.cardAction}
            disabled={addPending || !canAdd}
          >
            {addPending ? "Adding…" : "Add"}
          </button>
        </form>
      </section>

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
  const [draft, setDraft] = useState("");
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const formId = `competitor-${competitorName}-${title.replace(/\s+/g, "-").toLowerCase()}`;
  const canAdd = draft.trim().length > 0;

  return (
    <div className={settings.competitorField}>
      <h4 className={settings.competitorFieldTitle}>{title}</h4>
      {items.length === 0 ? (
        <p className={settings.cardEmpty}>None yet.</p>
      ) : (
        <ul className={settings.cardList}>
          {items.map((item) => (
            <li key={item} className={settings.cardListItem}>
              <span className={settings.competitorFieldLabel}>
                {item}
                {externalLinks ? (
                  <a
                    href={domainHref(item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={settings.competitorDomainLink}
                    aria-label={`Open ${item}`}
                  >
                    <ExternalLinkIcon size={14} />
                  </a>
                ) : null}
              </span>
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
        aria-label={title}
      />
      <form
        id={formId}
        action={action}
        className={settings.competitorFieldActions}
        onSubmit={() => setDraft("")}
      >
        <input type="hidden" name="competitor" value={competitorName} />
        {state?.error ? (
          <p className={settings.cardFooterError}>{state.error}</p>
        ) : null}
        <button
          type="submit"
          className={settings.cardAction}
          disabled={pending || !canAdd}
        >
          {pending ? "Adding…" : "Add"}
        </button>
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
    </div>
  );
}

function domainHref(domain: string): string {
  return `https://${domain}`;
}

function hasExtras(competitor: Competitor): boolean {
  return competitor.domains.length > 0 || competitor.aliases.length > 0;
}
