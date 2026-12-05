"use client";

import { AutoGrowTextarea } from "@/features/onboarding/AutoGrowTextarea";
import { EyeIcon, EyeOffIcon } from "@/features/onboarding/icons";
import styles from "@/features/onboarding/onboarding.module.css";
import type { PromptDraft, Step } from "@/features/onboarding/steps/meta";
import {
  COUNTRIES,
  type Country,
  countryLabel,
  LANGUAGES,
  type Language,
} from "@/lib/prompts/prompt-fields";

export function OnboardingStepFields({
  step,
  error,
  companyName,
  onCompanyNameChange,
  productName,
  onProductNameChange,
  productDrafts,
  onUpdateProductDraft,
  onRemoveProductDraft,
  onAddProductDraft,
  domain,
  onDomainChange,
  domainDrafts,
  onUpdateDomainDraft,
  onRemoveDomainDraft,
  onAddDomainDraft,
  promptDraft,
  promptDrafts,
  onUpdatePromptDraftText,
  onUpdatePromptDraftCountry,
  onUpdatePromptDraftLanguage,
  onRemovePromptDraft,
  onUpdateActivePromptText,
  onUpdateActivePromptCountry,
  onUpdateActivePromptLanguage,
  onClearActivePrompt,
  onAddPromptDraft,
  competitorText,
  onCompetitorTextChange,
  competitorDrafts,
  onUpdateCompetitorDraft,
  onRemoveCompetitorDraft,
  onAddCompetitorDraft,
  newPassword,
  onNewPasswordChange,
  showPassword,
  onToggleShowPassword,
}: {
  step: Step;
  error: string;
  companyName: string;
  onCompanyNameChange: (value: string) => void;
  productName: string;
  onProductNameChange: (value: string) => void;
  productDrafts: string[];
  onUpdateProductDraft: (index: number, value: string) => void;
  onRemoveProductDraft: (index: number) => void;
  onAddProductDraft: () => void;
  domain: string;
  onDomainChange: (value: string) => void;
  domainDrafts: string[];
  onUpdateDomainDraft: (index: number, value: string) => void;
  onRemoveDomainDraft: (index: number) => void;
  onAddDomainDraft: () => void;
  promptDraft: PromptDraft;
  promptDrafts: PromptDraft[];
  onUpdatePromptDraftText: (index: number, value: string) => void;
  onUpdatePromptDraftCountry: (index: number, country: Country) => void;
  onUpdatePromptDraftLanguage: (index: number, language: Language) => void;
  onRemovePromptDraft: (index: number) => void;
  onUpdateActivePromptText: (value: string) => void;
  onUpdateActivePromptCountry: (country: Country) => void;
  onUpdateActivePromptLanguage: (language: Language) => void;
  onClearActivePrompt: () => void;
  onAddPromptDraft: () => void;
  competitorText: string;
  onCompetitorTextChange: (value: string) => void;
  competitorDrafts: string[];
  onUpdateCompetitorDraft: (index: number, value: string) => void;
  onRemoveCompetitorDraft: (index: number) => void;
  onAddCompetitorDraft: () => void;
  newPassword: string;
  onNewPasswordChange: (value: string) => void;
  showPassword: boolean;
  onToggleShowPassword: () => void;
}) {
  return (
    <div className={styles.fields}>
      {step === "company" ? (
        <input
          className={styles.input}
          value={companyName}
          onChange={(event) => onCompanyNameChange(event.target.value)}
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
                      onUpdateProductDraft(index, event.target.value)
                    }
                    aria-label={`Product name ${index + 1}`}
                  />
                  <button
                    type="button"
                    className={styles.removeButton}
                    onClick={() => onRemoveProductDraft(index)}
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
            onChange={(event) => onProductNameChange(event.target.value)}
            placeholder="Your Product Name"
            aria-label="Product name"
            autoFocus
          />
          {productName.trim() ? (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onAddProductDraft}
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
                      onUpdateDomainDraft(index, event.target.value)
                    }
                    aria-label={`Domain ${index + 1}`}
                  />
                  <button
                    type="button"
                    className={styles.removeButton}
                    onClick={() => onRemoveDomainDraft(index)}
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
            onChange={(event) => onDomainChange(event.target.value)}
            placeholder="yourdomain.com"
            aria-label="Company domain"
            autoFocus
          />
          {domain.trim() ? (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onAddDomainDraft}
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
                        onUpdatePromptDraftText(index, event.target.value)
                      }
                      aria-label={`Prompt ${index + 1}`}
                    />
                    <div className={styles.promptMeta}>
                      <label
                        className={`${styles.promptField} ${styles.promptFieldCountry}`}
                      >
                        <span className={styles.promptFieldLabel}>Country</span>
                        <select
                          className={styles.metaSelect}
                          value={item.country}
                          onChange={(event) =>
                            onUpdatePromptDraftCountry(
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
                            onUpdatePromptDraftLanguage(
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
                        onClick={() => onRemovePromptDraft(index)}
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
                  onUpdateActivePromptText(event.target.value)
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
                      onUpdateActivePromptCountry(event.target.value as Country)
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
                      onUpdateActivePromptLanguage(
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
                  onClick={onClearActivePrompt}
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
              onClick={onAddPromptDraft}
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
                      onUpdateCompetitorDraft(index, event.target.value)
                    }
                    aria-label={`Competitor ${index + 1}`}
                  />
                  <button
                    type="button"
                    className={styles.removeButton}
                    onClick={() => onRemoveCompetitorDraft(index)}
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
            onChange={(event) => onCompetitorTextChange(event.target.value)}
            placeholder="Your Competitor Name"
            aria-label="Competitor name"
            autoFocus
          />
          {competitorText.trim() ? (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onAddCompetitorDraft}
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
                onChange={(event) => onNewPasswordChange(event.target.value)}
                autoComplete="new-password"
                autoFocus
              />
              <button
                type="button"
                className={styles.passwordToggle}
                onClick={onToggleShowPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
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
  );
}
