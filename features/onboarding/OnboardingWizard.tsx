"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useLayoutEffect, useRef, useState } from "react";
import {
  completeOnboardingAction,
  saveOnboardingCompanyAction,
  saveOnboardingCompetitorsAction,
  saveOnboardingDomainAction,
  saveOnboardingProductAction,
  saveOnboardingPromptsAction,
  updateOnboardingPasswordAction,
} from "@/app/(onboarding)/actions";
import styles from "@/features/onboarding/onboarding.module.css";
import { OnboardingStepFields } from "@/features/onboarding/steps/OnboardingStepFields";
import {
  createPromptDraft,
  type PromptDraft,
  renderStepCopy,
  renderStepTitle,
  STEPS,
  stepCanSkip,
} from "@/features/onboarding/steps/meta";
import {
  type Country,
  inferPromptCountry,
  inferPromptLanguage,
  type Language,
} from "@/lib/prompts/prompt-fields";

export function OnboardingWizard() {
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [companyName, setCompanyName] = useState("");
  const [productName, setProductName] = useState("");
  const [productDrafts, setProductDrafts] = useState<string[]>([]);
  const [domain, setDomain] = useState("");
  const [domainDrafts, setDomainDrafts] = useState<string[]>([]);
  const [promptDraft, setPromptDraft] = useState<PromptDraft>(() =>
    createPromptDraft(),
  );
  const [promptDrafts, setPromptDrafts] = useState<PromptDraft[]>([]);
  const [competitorText, setCompetitorText] = useState("");
  const [competitorDrafts, setCompetitorDrafts] = useState<string[]>([]);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const frameRef = useRef<HTMLElement>(null);

  const step = STEPS[stepIndex]?.id ?? "company";

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    function checkOverflow() {
      if (!frame) return;
      setOverflowing(frame.scrollHeight > frame.clientHeight + 1);
    }

    checkOverflow();
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(frame);
    window.addEventListener("resize", checkOverflow);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", checkOverflow);
    };
  }, [
    stepIndex,
    productDrafts.length,
    domainDrafts.length,
    promptDrafts.length,
    promptDraft.text,
    competitorDrafts.length,
    error,
  ]);

  async function finish() {
    const result = await completeOnboardingAction();
    if (result && "error" in result) {
      setError(result.error);
      return;
    }
    router.replace("/dashboard/visibility");
  }

  async function goNext(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (step === "company") {
        const result = await saveOnboardingCompanyAction(companyName);
        if (result && "error" in result) {
          setError(result.error);
          return;
        }
      } else if (step === "product") {
        const names = [
          ...productDrafts.map((item) => item.trim()).filter(Boolean),
          ...(productName.trim() ? [productName.trim()] : []),
        ];
        const result = await saveOnboardingProductAction(names);
        if (result && "error" in result) {
          setError(result.error);
          return;
        }
      } else if (step === "domain") {
        const domains = [
          ...domainDrafts.map((item) => item.trim()).filter(Boolean),
          ...(domain.trim() ? [domain.trim()] : []),
        ];
        const result = await saveOnboardingDomainAction(domains);
        if (result && "error" in result) {
          setError(result.error);
          return;
        }
      } else if (step === "prompts") {
        const prompts = [
          ...promptDrafts
            .map((item) => ({
              text: item.text.trim(),
              country: item.country,
              language: item.language,
            }))
            .filter((item) => item.text),
          ...(promptDraft.text.trim()
            ? [
                {
                  text: promptDraft.text.trim(),
                  country: promptDraft.country,
                  language: promptDraft.language,
                },
              ]
            : []),
        ];
        const result = await saveOnboardingPromptsAction(prompts);
        if (result && "error" in result) {
          setError(result.error);
          return;
        }
      } else if (step === "competitors") {
        const names = [
          ...competitorDrafts.map((item) => item.trim()).filter(Boolean),
          ...(competitorText.trim() ? [competitorText.trim()] : []),
        ];
        const result = await saveOnboardingCompetitorsAction(names);
        if (result && "error" in result) {
          setError(result.error);
          return;
        }
      } else if (step === "password") {
        if (newPassword.trim()) {
          const result = await updateOnboardingPasswordAction(newPassword);
          if (result && "error" in result) {
            setError(result.error);
            return;
          }
        }
        await finish();
        return;
      }

      setStepIndex((current) => Math.min(current + 1, STEPS.length - 1));
    } finally {
      setBusy(false);
    }
  }

  async function skip() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (step === "password") {
        await finish();
        return;
      }
      setStepIndex((current) => Math.min(current + 1, STEPS.length - 1));
    } finally {
      setBusy(false);
    }
  }

  function goBack() {
    if (busy || stepIndex === 0) return;
    setError("");
    setStepIndex((current) => Math.max(current - 1, 0));
  }

  function addProductDraft() {
    const name = productName.trim();
    if (!name) return;
    setProductDrafts((current) => [...current, name]);
    setProductName("");
  }

  function updateProductDraft(index: number, value: string) {
    setProductDrafts((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? value : item)),
    );
  }

  function removeProductDraft(index: number) {
    setProductDrafts((current) => current.filter((_, item) => item !== index));
  }

  function addDomainDraft() {
    const value = domain.trim();
    if (!value) return;
    setDomainDrafts((current) => [...current, value]);
    setDomain("");
  }

  function updateDomainDraft(index: number, value: string) {
    setDomainDrafts((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? value : item)),
    );
  }

  function removeDomainDraft(index: number) {
    setDomainDrafts((current) => current.filter((_, item) => item !== index));
  }

  function addPromptDraft() {
    const text = promptDraft.text.trim();
    if (!text) return;
    setPromptDrafts((current) => [
      ...current,
      {
        text,
        country: promptDraft.country,
        countryLocked: promptDraft.countryLocked,
        language: promptDraft.language,
        languageLocked: promptDraft.languageLocked,
      },
    ]);
    setPromptDraft(createPromptDraft());
  }

  function updatePromptDraftText(index: number, value: string) {
    setPromptDrafts((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        return {
          ...item,
          text: value,
          country: item.countryLocked
            ? item.country
            : inferPromptCountry(value),
          language: item.languageLocked
            ? item.language
            : inferPromptLanguage(value),
        };
      }),
    );
  }

  function updatePromptDraftCountry(index: number, country: Country) {
    setPromptDrafts((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, country, countryLocked: true } : item,
      ),
    );
  }

  function updatePromptDraftLanguage(index: number, language: Language) {
    setPromptDrafts((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, language, languageLocked: true }
          : item,
      ),
    );
  }

  function removePromptDraft(index: number) {
    setPromptDrafts((current) => current.filter((_, item) => item !== index));
  }

  function updateActivePromptText(value: string) {
    setPromptDraft((current) => ({
      ...current,
      text: value,
      country: current.countryLocked
        ? current.country
        : inferPromptCountry(value),
      language: current.languageLocked
        ? current.language
        : inferPromptLanguage(value),
    }));
  }

  function updateActivePromptCountry(country: Country) {
    setPromptDraft((current) => ({
      ...current,
      country,
      countryLocked: true,
    }));
  }

  function updateActivePromptLanguage(language: Language) {
    setPromptDraft((current) => ({
      ...current,
      language,
      languageLocked: true,
    }));
  }

  function addCompetitorDraft() {
    const name = competitorText.trim();
    if (!name) return;
    setCompetitorDrafts((current) => [...current, name]);
    setCompetitorText("");
  }

  function updateCompetitorDraft(index: number, value: string) {
    setCompetitorDrafts((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? value : item)),
    );
  }

  function removeCompetitorDraft(index: number) {
    setCompetitorDrafts((current) =>
      current.filter((_, item) => item !== index),
    );
  }

  return (
    <main
      ref={frameRef}
      className={
        overflowing ? `${styles.frame} ${styles.frameOverflow}` : styles.frame
      }
    >
      <p className={styles.brand}>Zurpaz</p>
      {step !== "password" ? (
        <ol className={styles.stepper} aria-label="Onboarding steps">
          {STEPS.filter((item) => item.id !== "password").map((item, index) => {
            const state =
              index < stepIndex
                ? "done"
                : index === stepIndex
                  ? "current"
                  : "upcoming";
            return (
              <li
                key={item.id}
                className={
                  state === "done"
                    ? styles.stepDone
                    : state === "current"
                      ? styles.stepCurrent
                      : styles.stepUpcoming
                }
                aria-current={state === "current" ? "step" : undefined}
              >
                <span className={styles.stepDot} aria-hidden="true" />
                <span className={styles.stepLabel}>{item.label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}
      <form className={styles.panel} onSubmit={(event) => void goNext(event)}>
        <div className={styles.intro}>
          {renderStepTitle(step)}
          {renderStepCopy(step)}
        </div>
        <OnboardingStepFields
          step={step}
          error={error}
          companyName={companyName}
          onCompanyNameChange={setCompanyName}
          productName={productName}
          onProductNameChange={setProductName}
          productDrafts={productDrafts}
          onUpdateProductDraft={updateProductDraft}
          onRemoveProductDraft={removeProductDraft}
          onAddProductDraft={addProductDraft}
          domain={domain}
          onDomainChange={setDomain}
          domainDrafts={domainDrafts}
          onUpdateDomainDraft={updateDomainDraft}
          onRemoveDomainDraft={removeDomainDraft}
          onAddDomainDraft={addDomainDraft}
          promptDraft={promptDraft}
          promptDrafts={promptDrafts}
          onUpdatePromptDraftText={updatePromptDraftText}
          onUpdatePromptDraftCountry={updatePromptDraftCountry}
          onUpdatePromptDraftLanguage={updatePromptDraftLanguage}
          onRemovePromptDraft={removePromptDraft}
          onUpdateActivePromptText={updateActivePromptText}
          onUpdateActivePromptCountry={updateActivePromptCountry}
          onUpdateActivePromptLanguage={updateActivePromptLanguage}
          onClearActivePrompt={() => setPromptDraft(createPromptDraft())}
          onAddPromptDraft={addPromptDraft}
          competitorText={competitorText}
          onCompetitorTextChange={setCompetitorText}
          competitorDrafts={competitorDrafts}
          onUpdateCompetitorDraft={updateCompetitorDraft}
          onRemoveCompetitorDraft={removeCompetitorDraft}
          onAddCompetitorDraft={addCompetitorDraft}
          newPassword={newPassword}
          onNewPasswordChange={setNewPassword}
          showPassword={showPassword}
          onToggleShowPassword={() => setShowPassword((current) => !current)}
        />

        <div className={styles.actions}>
          {stepIndex > 0 ? (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={goBack}
              disabled={busy}
            >
              Back
            </button>
          ) : (
            <span />
          )}
          <div className={styles.actionGroup}>
            {stepCanSkip(step) ? (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => void skip()}
                disabled={busy}
              >
                {step === "prompts" ? "Do later" : "Skip"}
              </button>
            ) : null}
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={busy || (step === "company" && !companyName.trim())}
            >
              {busy ? "Saving…" : step === "password" ? "Finish" : "Continue"}
            </button>
          </div>
        </div>
      </form>
    </main>
  );
}
