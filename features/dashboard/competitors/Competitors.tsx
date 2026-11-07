"use client";

import { useState } from "react";
import { CompetitorChart } from "@/features/dashboard/competitors/chart/CompetitorChart";
import { ShareOfVoiceTable } from "@/features/dashboard/competitors/share/ShareOfVoiceTable";
import {
  colorForName,
  competitorSamplesOf,
  landscapeEntities,
  overallEntityShares,
} from "@/lib/competitors";
import type { Run } from "@/lib/run-fields";
import styles from "@/app/page.module.css";
import competitors from "@/features/dashboard/competitors/competitors.module.css";

export function Competitors({
  runs,
  brandNames,
  competitorNames,
}: {
  runs: Run[];
  brandNames: string[];
  competitorNames: string[];
}) {
  const entities = landscapeEntities(brandNames, competitorNames);
  const names = entities.map((entity) => entity.label);
  const shares = overallEntityShares(runs, entities);
  const samples = competitorSamplesOf(runs, entities);
  const [focusNames, setFocusNames] = useState<string[]>([]);

  function toggleFocus(name: string) {
    setFocusNames((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  }

  if (names.length === 0) {
    return <p className={styles.summary}>No brand names or competitors yet.</p>;
  }

  return (
    <div className={styles.dashboard}>
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Share of voice</h2>
        <p className={styles.summary}>
          Share of answers that name each company.
        </p>
        <ShareOfVoiceTable
          shares={shares}
          names={names}
          focusNames={focusNames}
          onToggleFocus={toggleFocus}
        />
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Competitor visibility</h2>
        <div className={styles.legend}>
          {names.map((name) => (
            <button
              key={name}
              type="button"
              className={
                focusNames.includes(name)
                  ? `${styles.legendItem} ${styles.legendItemActive}`
                  : styles.legendItem
              }
              onClick={() => toggleFocus(name)}
            >
              <span
                className={competitors.shareSwatch}
                style={{ background: colorForName(name, names) }}
              />
              {name}
            </button>
          ))}
        </div>
        {samples.length === 0 ? (
          <p className={styles.summary}>Run prompts to see the chart.</p>
        ) : (
          <CompetitorChart
            samples={samples}
            names={names}
            focusNames={focusNames}
          />
        )}
      </section>
    </div>
  );
}
