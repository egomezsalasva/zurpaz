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
import { AutoGrowTextarea } from "@/features/onboarding/AutoGrowTextarea";
import styles from "@/features/onboarding/onboarding.module.css";
import {
  COUNTRIES,
  type Country,
  countryLabel,
  DEFAULT_COUNTRY,
  inferPromptCountry,
  inferPromptLanguage,
  LANGUAGES,
  type Language,
} from "@/lib/prompts/prompt-fields";

const STEPS = [
  { id: "company", label: "Company" },
  { id: "product", label: "Product" },
  { id: "domain", label: "Domain" },
  { id: "prompts", label: "Prompts" },
  { id: "competitors", label: "Competitors" },
  { id: "password", label: "Password" },
] as const;

type Step = (typeof STEPS)[number]["id"];

type PromptDraft = {
  text: string;
  country: Country;
  countryLocked: boolean;
  language: Language;
  languageLocked: boolean;
};

function createPromptDraft(text = ""): PromptDraft {
  return {
    text,
    country: text.trim() ? inferPromptCountry(text) : DEFAULT_COUNTRY,
    countryLocked: false,
    language: text.trim() ? inferPromptLanguage(text) : "en",
    languageLocked: false,
  };
}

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
        <div className={styles.fields}>
          {step === "company" ? (
            <input
              className={styles.input}
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
              placeholder="Your Company Name"
              aria-label="Company name"
              autoFocus
              required
            />
          ) : null}

          {step === "product" ? (
            <div className={styles.stack}>
              {productDrafts.length > 0 ? (
                <ul className={styles.chipList}>
                  {productDrafts.map((item, index) => (
                    <li key={index} className={styles.inputRow}>
                      <input
                        className={styles.input}
                        value={item}
                        onChange={(event) =>
                          updateProductDraft(index, event.target.value)
                        }
                        aria-label={`Product name ${index + 1}`}
                      />
                      <button
                        type="button"
                        className={styles.removeButton}
                        onClick={() => removeProductDraft(index)}
                        aria-label={`Remove product ${index + 1}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <input
                className={styles.input}
                value={productName}
                onChange={(event) => setProductName(event.target.value)}
                placeholder="Your Product Name"
                aria-label="Product name"
                autoFocus
              />
              {productName.trim() ? (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={addProductDraft}
                >
                  + Add Another Product Name
                </button>
              ) : null}
            </div>
          ) : null}

          {step === "domain" ? (
            <div className={styles.stack}>
              {domainDrafts.length > 0 ? (
                <ul className={styles.chipList}>
                  {domainDrafts.map((item, index) => (
                    <li key={index} className={styles.inputRow}>
                      <input
                        className={styles.input}
                        value={item}
                        onChange={(event) =>
                          updateDomainDraft(index, event.target.value)
                        }
                        aria-label={`Domain ${index + 1}`}
                      />
                      <button
                        type="button"
                        className={styles.removeButton}
                        onClick={() => removeDomainDraft(index)}
                        aria-label={`Remove domain ${index + 1}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <input
                className={styles.input}
                value={domain}
                onChange={(event) => setDomain(event.target.value)}
                placeholder="yourdomain.com"
                aria-label="Company domain"
                autoFocus
              />
              {domain.trim() ? (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={addDomainDraft}
                >
                  + Add Another Domain
                </button>
              ) : null}
            </div>
          ) : null}

          {step === "prompts" ? (
            <div className={styles.stack}>
              {promptDrafts.length > 0 ? (
                <ul className={styles.chipList}>
                  {promptDrafts.map((item, index) => (
                    <li key={index} className={styles.promptRow}>
                      <span className={styles.promptNumber} aria-hidden="true">
                        {index + 1}
                      </span>
                      <div className={styles.promptBody}>
                        <AutoGrowTextarea
                          className={styles.promptTextarea}
                          value={item.text}
                          onChange={(event) =>
                            updatePromptDraftText(index, event.target.value)
                          }
                          aria-label={`Prompt ${index + 1}`}
                        />
                        <div className={styles.promptMeta}>
                          <label
                            className={`${styles.promptField} ${styles.promptFieldCountry}`}
                          >
                            <span className={styles.promptFieldLabel}>
                              Country
                            </span>
                            <select
                              className={styles.metaSelect}
                              value={item.country}
                              onChange={(event) =>
                                updatePromptDraftCountry(
                                  index,
                                  event.target.value as Country,
                                )
                              }
                              aria-label={`Country for prompt ${index + 1}`}
                            >
                              {COUNTRIES.map((country) => (
                                <option key={country.code} value={country.code}>
                                  {countryLabel(country.code)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label
                            className={`${styles.promptField} ${styles.promptFieldLanguage}`}
                          >
                            <span className={styles.promptFieldLabel}>
                              Language
                            </span>
                            <select
                              className={styles.metaSelect}
                              value={item.language}
                              onChange={(event) =>
                                updatePromptDraftLanguage(
                                  index,
                                  event.target.value as Language,
                                )
                              }
                              aria-label={`Language for prompt ${index + 1}`}
                            >
                              {LANGUAGES.map((language) => (
                                <option key={language} value={language}>
                                  {language}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="button"
                            className={styles.removeButton}
                            onClick={() => removePromptDraft(index)}
                            aria-label={`Remove prompt ${index + 1}`}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className={styles.promptRow}>
                <span className={styles.promptNumber} aria-hidden="true">
                  {promptDrafts.length + 1}
                </span>
                <div className={styles.promptBody}>
                  <AutoGrowTextarea
                    className={styles.promptTextarea}
                    value={promptDraft.text}
                    onChange={(event) =>
                      updateActivePromptText(event.target.value)
                    }
                    placeholder="What are the best tools for…?"
                    aria-label={`Prompt ${promptDrafts.length + 1}`}
                    autoFocus
                  />
                  <div className={styles.promptMeta}>
                    <label
                      className={`${styles.promptField} ${styles.promptFieldCountry}`}
                    >
                      <span className={styles.promptFieldLabel}>Country</span>
                      <select
                        className={styles.metaSelect}
                        value={promptDraft.country}
                        onChange={(event) =>
                          updateActivePromptCountry(
                            event.target.value as Country,
                          )
                        }
                        aria-label={`Country for prompt ${promptDrafts.length + 1}`}
                      >
                        {COUNTRIES.map((country) => (
                          <option key={country.code} value={country.code}>
                            {countryLabel(country.code)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label
                      className={`${styles.promptField} ${styles.promptFieldLanguage}`}
                    >
                      <span className={styles.promptFieldLabel}>Language</span>
                      <select
                        className={styles.metaSelect}
                        value={promptDraft.language}
                        onChange={(event) =>
                          updateActivePromptLanguage(
                            event.target.value as Language,
                          )
                        }
                        aria-label={`Language for prompt ${promptDrafts.length + 1}`}
                      >
                        {LANGUAGES.map((language) => (
                          <option key={language} value={language}>
                            {language}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className={styles.removeButton}
                      onClick={() => setPromptDraft(createPromptDraft())}
                      aria-label={`Clear prompt ${promptDrafts.length + 1}`}
                      disabled={!promptDraft.text.trim()}
                    >
                      ×
                    </button>
                  </div>
                </div>
              </div>
              {promptDraft.text.trim() ? (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={addPromptDraft}
                >
                  + Add Another Prompt
                </button>
              ) : null}
            </div>
          ) : null}

          {step === "competitors" ? (
            <div className={styles.stack}>
              {competitorDrafts.length > 0 ? (
                <ul className={styles.chipList}>
                  {competitorDrafts.map((item, index) => (
                    <li key={index} className={styles.inputRow}>
                      <input
                        className={styles.input}
                        value={item}
                        onChange={(event) =>
                          updateCompetitorDraft(index, event.target.value)
                        }
                        aria-label={`Competitor ${index + 1}`}
                      />
                      <button
                        type="button"
                        className={styles.removeButton}
                        onClick={() => removeCompetitorDraft(index)}
                        aria-label={`Remove competitor ${index + 1}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <input
                className={styles.input}
                value={competitorText}
                onChange={(event) => setCompetitorText(event.target.value)}
                placeholder="Your Competitor Name"
                aria-label="Competitor name"
                autoFocus
              />
              {competitorText.trim() ? (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={addCompetitorDraft}
                >
                  + Add Another Competitor
                </button>
              ) : null}
            </div>
          ) : null}

          {step === "password" ? (
            <div className={styles.stack}>
              <label className={styles.field}>
                New password
                <span className={styles.passwordField}>
                  <input
                    className={styles.input}
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    autoComplete="new-password"
                    autoFocus
                  />
                  <button
                    type="button"
                    className={styles.passwordToggle}
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </span>
              </label>
            </div>
          ) : null}

          {error ? <p className={styles.error}>{error}</p> : null}
        </div>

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

function stepCanSkip(step: Step): boolean {
  return (
    step === "product" ||
    step === "domain" ||
    step === "prompts" ||
    step === "competitors" ||
    step === "password"
  );
}

function renderStepTitle(step: Step) {
  const titles: Record<Step, string> = {
    company: "What’s your company name?",
    product: "Any product name to track?",
    domain: "What are your company domains?",
    prompts: "Add prompts to track",
    competitors: "Who are your competitors?",
    password: "Change your password?",
  };
  return <h1 className={styles.title}>{titles[step]}</h1>;
}

function renderStepCopy(step: Step) {
  const copy: Record<Step, string> = {
    company:
      "Used as your workspace name and searched in AI answers along with products.",
    product: "Optional product names or aliases engines might use.",
    domain:
      "Used for website improvement recommendations and more accurate visibility and citations.",
    prompts:
      "You need at least one active prompt to run Brand Visibility. You can add more later.",
    competitors: "So we can compare your brand against others in AI answers.",
    password:
      "Set a new password for this account, or skip to keep the invite one. If you forget the new password, contact whoever invited you to this account.",
  };
  return <p className={styles.copy}>{copy[step]}</p>;
}

function EyeIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a3 3 0 0 0 4.2 4.2" />
      <path d="M9.9 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.2 3.3" />
      <path d="M6.7 6.7C4 8.6 2 12 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.3-.9" />
    </svg>
  );
}
