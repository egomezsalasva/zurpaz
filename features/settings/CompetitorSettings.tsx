"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import {
  addCompetitorAction,
  addCompetitorAliasAction,
  addCompetitorDomainAction,
  removeCompetitorAction,
  removeCompetitorAliasAction,
  removeCompetitorDomainAction,
  setCompetitorColorAction,
} from "@/app/actions";
import styles from "@/app/page.module.css";
import { Modal } from "@/features/shared/modal/Modal";
import shared from "@/features/shared/shared.module.css";
import {
  type BrandSettings as Brand,
  brandAliases,
  type Competitor,
  normalizeHexColor,
} from "@/lib/brand-fields";
import { colorForName, landscapeEntities } from "@/lib/competitors";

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
        <CompetitorColorModal
          key={colorTarget.name}
          competitor={colorTarget}
          defaultColor={colorForName(colorTarget.name, landscapeNames)}
          onClose={() => setColorTarget(null)}
        />
      ) : null}
    </div>
  );
}

function CompetitorColorModal({
  competitor,
  defaultColor,
  onClose,
}: {
  competitor: Competitor;
  defaultColor: string;
  onClose: () => void;
}) {
  const [hex, setHex] = useState(competitor.color ?? defaultColor);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const normalized = normalizeHexColor(hex);
  const canSave =
    normalized !== null && normalized !== (competitor.color ?? defaultColor);

  useEffect(() => {
    setHex(competitor.color ?? defaultColor);
    setError(null);
  }, [competitor.color, defaultColor]);

  function saveColor(value: string) {
    const next = normalizeHexColor(value);
    if (!next) {
      setError("Enter a color like #0f8f78.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("competitor", competitor.name);
      formData.set("value", next);
      const result = await setCompetitorColorAction(null, formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setHex(next);
    });
  }

  function resetColor() {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("competitor", competitor.name);
      formData.set("value", "");
      const result = await setCompetitorColorAction(null, formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setHex(defaultColor);
    });
  }

  return (
    <Modal
      title={`Color · ${competitor.name}`}
      titleId={`competitor-color-${competitor.name}`}
      onClose={onClose}
      closeDisabled={pending}
      actions={
        <>
          <button
            type="button"
            className={shared.modalSecondary}
            disabled={pending || competitor.color === null}
            onClick={resetColor}
          >
            Reset to default
          </button>
          <button
            type="button"
            className={shared.modalPrimary}
            disabled={pending || !canSave}
            onClick={() => saveColor(hex)}
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className={styles.competitorColorModalRow}>
        <label className={styles.competitorColorPickerWrap}>
          <span className={styles.competitorColorPickerFace} aria-hidden>
            <span
              className={styles.competitorColorPickerSwatch}
              style={{ background: normalized ?? defaultColor }}
            />
          </span>
          <input
            type="color"
            className={styles.competitorColorPickerInput}
            value={normalized ?? defaultColor}
            disabled={pending}
            aria-label="Color picker"
            onChange={(event) => {
              const next = event.currentTarget.value;
              setHex(next);
              saveColor(next);
            }}
          />
        </label>
        <input
          value={hex}
          onChange={(event) => {
            setHex(event.currentTarget.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              saveColor(hex);
            }
          }}
          placeholder="#0f8f78"
          aria-label="Color hex"
          className={styles.competitorColorHexInput}
          disabled={pending}
        />
      </div>
      {error || (hex.trim() && !normalized) ? (
        <p className={styles.error}>
          {error ?? "Enter a valid hex color like #0f8f78."}
        </p>
      ) : null}
    </Modal>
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
