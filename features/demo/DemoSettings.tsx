"use client";

import { useActionState } from "react";
import {
  applyDemoDatasetAction,
  type DemoSettingsState,
} from "@/app/demo-settings-actions";
import styles from "@/app/page.module.css";
import settings from "@/features/settings/settings.module.css";
import type { DemoDatasetInfo } from "@/lib/demo-seed";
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

  return (
    <div className={settings.brandStack}>
      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h1 className={settings.cardTitle}>Demo settings</h1>
          <p className={settings.cardCopy}>
            Switch the seeded industry data for this demo account. No sidenav
            link — open <code>/demo-settings</code> directly.
          </p>
        </div>
        <div className={settings.cardBody}>
          <form
            key={state?.dataset ?? currentDatasetId ?? "none"}
            action={action}
            className={demo.form}
          >
            <fieldset className={demo.fieldset} disabled={pending}>
              <legend className={demo.legend}>Industry dataset</legend>
              <ul className={demo.list}>
                {datasets.map((dataset) => {
                  const activeId = state?.dataset ?? currentDatasetId;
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
                            {activeId === dataset.id
                              ? " · currently loaded"
                              : ""}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>

            {state?.error ? (
              <p className={styles.error} role="alert">
                {state.error}
              </p>
            ) : null}
            {state?.ok ? (
              <p className={demo.success} role="status">
                Loaded {state.label}. Open Dashboard or Prompts to review.
              </p>
            ) : null}

            <button
              type="submit"
              className={styles.buyMoreButton}
              disabled={pending}
            >
              {pending ? "Applying…" : "Apply dataset"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
