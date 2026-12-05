"use client";

import { useEffect, useState } from "react";
import {
  CREDIT_PRESETS,
  isCreditPreset,
  parseCreditAmount,
} from "@/features/credits/credit-presets";
import styles from "@/features/credits/credits.module.css";
import { Modal } from "@/features/shared/modal/Modal";
import { SoftActionTip } from "@/features/shared/SoftActionTip";
import {
  estimateMonthlyChargeUsd,
  estimateSampleChargeUsd,
  SCHEDULE_OPTIONS,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import shared from "@/features/shared/shared.module.css";
import { formatApproxWholeUsd, formatCost, roundUsd } from "@/lib/cost";
import { isScheduleCadence } from "@/lib/visibility/visibility-autorun";

type PaymentMode = "one-time" | "recurring";

const PAYMENT_OPTIONS: {
  value: PaymentMode;
  label: string;
  hint: string;
}[] = [
  {
    value: "one-time",
    label: "One-time payment",
    hint: "Pay once for credit",
  },
  {
    value: "recurring",
    label: "Recurring",
    hint: "Billed monthly",
  },
];

const RECURRING_CARRYOVER_TIP = "Unused credit carries over to the next month.";

function clampPromptCount(value: number): number {
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(100, Math.floor(value));
}

function ceilUsd(value: number): number {
  return Math.max(1, Math.ceil(value));
}

function amountChoice(value: number): string {
  return String(ceilUsd(value));
}

export function CreditsModal({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<PaymentMode>("one-time");
  const [amount, setAmount] = useState("50");
  const [prompts, setPrompts] = useState(1);
  const [cadence, setCadence] = useState<ScheduleCadence>("daily");
  const [savedPrompts, setSavedPrompts] = useState<number | null>(null);
  const [savedCadence, setSavedCadence] = useState<ScheduleCadence | null>(
    null,
  );
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [countRes, scheduleRes] = await Promise.all([
          fetch("/api/prompts/count"),
          fetch("/api/visibility/schedule"),
        ]);

        let nextPrompts = 1;
        if (countRes.ok) {
          const data: unknown = await countRes.json();
          if (typeof data === "object" && data !== null) {
            const activeCount = (data as { activeCount?: unknown }).activeCount;
            if (typeof activeCount === "number" && activeCount > 0) {
              nextPrompts = clampPromptCount(activeCount);
            }
          }
        }

        let nextCadence: ScheduleCadence = "daily";
        if (scheduleRes.ok) {
          const data: unknown = await scheduleRes.json();
          if (typeof data === "object" && data !== null) {
            const cadenceValue = (data as { cadence?: unknown }).cadence;
            if (isScheduleCadence(cadenceValue)) {
              nextCadence = cadenceValue;
            }
          }
        }

        if (cancelled) return;
        setPrompts(nextPrompts);
        setCadence(nextCadence);
        setSavedPrompts(nextPrompts);
        setSavedCadence(nextCadence);
      } catch {
        // Keep local defaults if workspace settings cannot be loaded.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const parsed = parseCreditAmount(amount);
  const selectedPreset =
    parsed !== null && isCreditPreset(parsed) ? parsed : null;
  const perRun = estimateSampleChargeUsd(prompts);
  const monthly = estimateMonthlyChargeUsd(prompts, cadence);
  const yearly = roundUsd(monthly * 12);
  const monthlyChoice = amountChoice(monthly);
  const yearlyChoice = amountChoice(yearly);
  const currentPrompts = savedPrompts ?? prompts;
  const currentCadence = savedCadence ?? cadence;
  const currentMonthly = estimateMonthlyChargeUsd(
    currentPrompts,
    currentCadence,
  );
  const currentYearly = roundUsd(currentMonthly * 12);
  const currentMonthlyChoice = amountChoice(currentMonthly);
  const currentYearlyChoice = amountChoice(currentYearly);
  const selectedCurrentEstimate =
    parsed !== null && parsed === Number(currentMonthlyChoice)
      ? "month"
      : parsed !== null && parsed === Number(currentYearlyChoice)
        ? "year"
        : null;
  const selectedCalcEstimate =
    parsed !== null && parsed === Number(monthlyChoice)
      ? "month"
      : parsed !== null && parsed === Number(yearlyChoice)
        ? "year"
        : null;
  const canPayOneTime =
    mode === "one-time" && parsed !== null && parsed >= 1 && !paying;

  async function startCheckout() {
    if (!canPayOneTime || parsed === null) return;
    setPaying(true);
    setPayError("");
    try {
      const response = await fetch("/api/credits/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountUsd: parsed }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof data === "object" &&
          data !== null &&
          typeof (data as { error?: unknown }).error === "string"
            ? (data as { error: string }).error
            : "Could not start checkout.";
        setPayError(message);
        return;
      }
      const url =
        typeof data === "object" && data !== null
          ? (data as { url?: unknown }).url
          : null;
      if (typeof url !== "string" || !url) {
        setPayError("Could not start checkout.");
        return;
      }
      window.location.assign(url);
    } catch {
      setPayError("Could not start checkout.");
    } finally {
      setPaying(false);
    }
  }

  return (
    <Modal
      title="Get credit"
      titleId="get-credit-title"
      copy={
        mode === "one-time"
          ? "Add credit for visibility runs."
          : "Recurring billing is not available yet. Use a one-time payment."
      }
      onClose={onClose}
      actions={
        <>
          <button
            type="button"
            className={shared.modalSecondary}
            onClick={onClose}
            disabled={paying}
          >
            Close
          </button>
          <button
            type="button"
            className={shared.modalPrimary}
            disabled={!canPayOneTime}
            title={
              mode === "recurring"
                ? "Recurring payments coming soon"
                : undefined
            }
            onClick={() => {
              void startCheckout();
            }}
          >
            {paying
              ? "Redirecting…"
              : mode === "recurring"
                ? "Pay · Coming soon"
                : parsed !== null
                  ? `Pay · $${parsed.toFixed(2)}`
                  : "Pay"}
          </button>
        </>
      }
    >
      <div className={styles.body}>
        {payError ? <p className={styles.payError}>{payError}</p> : null}
        <div
          className={shared.optionList}
          role="radiogroup"
          aria-label="Payment type"
        >
          {PAYMENT_OPTIONS.map((option) => {
            const selected = mode === option.value;
            return (
              <div
                key={option.value}
                className={
                  selected
                    ? `${styles.paymentOption} ${styles.paymentOptionActive}`
                    : styles.paymentOption
                }
              >
                <label className={styles.paymentOptionHead}>
                  <input
                    type="radio"
                    name="credit-payment-mode"
                    value={option.value}
                    checked={selected}
                    onChange={() => setMode(option.value)}
                  />
                  <span className={styles.titleWithInfo}>
                    <span className={shared.optionRowLabel}>
                      {option.label}
                    </span>
                    {option.value === "recurring" ? (
                      <SoftActionTip
                        active
                        placement="top"
                        message={RECURRING_CARRYOVER_TIP}
                      >
                        <button
                          type="button"
                          className={styles.infoButton}
                          aria-label={RECURRING_CARRYOVER_TIP}
                          onClick={(event) => event.preventDefault()}
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 12 12"
                            aria-hidden="true"
                          >
                            <circle
                              cx="6"
                              cy="6"
                              r="5.25"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1"
                            />
                            <path
                              d="M6 5.25v3.5M6 3.4h.01"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.2"
                              strokeLinecap="round"
                            />
                          </svg>
                        </button>
                      </SoftActionTip>
                    ) : null}
                  </span>
                  <span className={shared.optionRowHint}>{option.hint}</span>
                </label>
                {selected ? (
                  <div className={styles.amountRow}>
                    <label className={styles.amountField}>
                      <span className={styles.amountPrefix}>$</span>
                      <input
                        className={styles.amountInput}
                        type="number"
                        inputMode="decimal"
                        min={1}
                        step={1}
                        placeholder="Amount"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                        aria-label={`${option.label} amount`}
                      />
                    </label>
                    <div
                      className={styles.presets}
                      role="group"
                      aria-label="Amount presets"
                    >
                      {CREDIT_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={
                            selectedPreset === preset
                              ? styles.presetActive
                              : styles.preset
                          }
                          onClick={() => setAmount(String(preset))}
                        >
                          ${preset}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <details className={styles.accordion}>
          <summary className={styles.accordionSummary}>
            <span className={styles.accordionTitle}>Calculate</span>
            <span
              className={styles.estimatePicks}
              role="group"
              aria-label="Current estimate"
              onClick={(event) => event.preventDefault()}
            >
              <span className={styles.estimateLabel}>Current</span>
              <button
                type="button"
                className={
                  selectedCurrentEstimate === "month"
                    ? styles.compactPresetActive
                    : styles.compactPreset
                }
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setAmount(currentMonthlyChoice);
                }}
              >
                {formatApproxWholeUsd(currentMonthly)}/mo
              </button>
              <button
                type="button"
                className={
                  selectedCurrentEstimate === "year"
                    ? styles.compactPresetActive
                    : styles.compactPreset
                }
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setAmount(currentYearlyChoice);
                }}
              >
                {formatApproxWholeUsd(currentYearly)}/yr
              </button>
            </span>
            <span className={styles.accordionChevron} aria-hidden>
              <svg
                width="12"
                height="8"
                viewBox="0 0 12 8"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M1 1.5L6 6.5L11 1.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </summary>
          <div className={styles.accordionBody}>
            <div className={styles.sliderBlock}>
              <div className={styles.sliderLabelRow}>
                <span className={styles.sliderLabel}>Active prompts</span>
                <span className={styles.sliderValue}>{prompts}</span>
              </div>
              <input
                className={styles.slider}
                type="range"
                min={1}
                max={100}
                step={1}
                value={prompts}
                onChange={(event) => setPrompts(Number(event.target.value))}
                aria-label="Active prompts"
              />
            </div>

            <div
              className={styles.cadenceList}
              role="radiogroup"
              aria-label="Run cadence"
            >
              {SCHEDULE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={
                    cadence === option.value
                      ? styles.cadenceChipActive
                      : styles.cadenceChip
                  }
                >
                  <input
                    type="radio"
                    name="credit-calc-cadence"
                    value={option.value}
                    checked={cadence === option.value}
                    onChange={() => setCadence(option.value)}
                  />
                  {option.label}
                </label>
              ))}
            </div>

            <div className={styles.result}>
              <div
                className={styles.resultPicks}
                role="group"
                aria-label="Calculated estimate"
              >
                <button
                  type="button"
                  className={
                    selectedCalcEstimate === "month"
                      ? styles.presetActive
                      : styles.preset
                  }
                  onClick={() => setAmount(monthlyChoice)}
                >
                  {formatApproxWholeUsd(monthly)} / month
                </button>
                <button
                  type="button"
                  className={
                    selectedCalcEstimate === "year"
                      ? styles.presetActive
                      : styles.preset
                  }
                  onClick={() => setAmount(yearlyChoice)}
                >
                  {formatApproxWholeUsd(yearly)} / year
                </button>
              </div>
              <p className={styles.resultMuted}>
                {formatCost(perRun, { estimated: true })} per run · {prompts}{" "}
                prompt{prompts === 1 ? "" : "s"} × 3 models
              </p>
            </div>
          </div>
        </details>
      </div>
    </Modal>
  );
}
