"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  applyDemoDatasetAction,
  type DemoSettingsState,
} from "@/app/(app)/demo-settings/actions";
import settings from "@/features/settings/settings.module.css";
import type { DemoDatasetInfo } from "@/lib/demo/demo-seed";
import demo from "./demo-settings.module.css";

export function DemoSettings({
  datasets,
  currentDatasetId,
}: {
  datasets: DemoDatasetInfo[];
  currentDatasetId: string | null;
}) {
  const [state, action, pending] = useActionState<DemoSettingsState, FormData>(
    applyDemoDatasetAction,
    null,
  );

  const activeId = state?.dataset ?? currentDatasetId;

  return (
    <div className={settings.brandStack}>
      <form action={action} className={settings.card}>
        <div className={settings.cardHeader}>
          <h1 className={settings.cardTitle}>Demo settings</h1>
        </div>
        <div className={settings.cardBody}>
          <div className={demo.form}>
            <fieldset className={demo.fieldset} disabled={pending}>
              <legend className={demo.legend}>Industry dataset</legend>
              <ul className={demo.list}>
                {datasets.map((dataset) => {
                  const selected = activeId === dataset.id;
                  return (
                    <li key={dataset.id}>
                      <label className={demo.option}>
                        <input
                          type="radio"
                          name="dataset"
                          value={dataset.id}
                          defaultChecked={selected}
                          required
                        />
                        <span className={demo.optionCopy}>
                          <span className={demo.optionLabel}>
                            {dataset.label}
                          </span>
                          <span className={demo.optionMeta}>
                            {dataset.companyName}
                          </span>
                        </span>
                        {selected ? (
                          <span className={demo.activePill}>Active</span>
                        ) : null}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          </div>
        </div>
        <div className={settings.cardFooter}>
          {state?.error ? (
            <p className={settings.cardFooterError} role="alert">
              {state.error}
            </p>
          ) : state?.ok ? (
            <p className={settings.cardFooterHint} role="status">
              Loaded {state.label}. Open Dashboard or Prompts to review.
            </p>
          ) : null}
          <div className={demo.footerActions}>
            {state?.ok ? (
              <Link
                href="/dashboard/visibility"
                className={demo.secondaryAction}
              >
                Go to dashboard
              </Link>
            ) : null}
            <button
              type="submit"
              className={settings.cardAction}
              disabled={pending}
            >
              {pending ? "Applying…" : "Apply dataset"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
