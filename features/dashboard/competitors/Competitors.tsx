"use client";

import { useLayoutEffect, useState } from "react";
import styles from "@/app/page.module.css";
import { CompetitorChart } from "@/features/dashboard/competitors/chart/CompetitorChart";
import comp from "@/features/dashboard/competitors/competitors.module.css";
import { ShareOfVoicePie } from "@/features/dashboard/competitors/share/ShareOfVoicePie";
import { ShareOfVoiceTable } from "@/features/dashboard/competitors/share/ShareOfVoiceTable";
import { ActionRequirementsGuide } from "@/features/shared/ActionRequirementsGuide";
import { type BrandSettings, brandAliases } from "@/lib/brand-fields";
import {
  colorForName,
  competitorSamplesOf,
  entityColorsByName,
  landscapeEntities,
  overallEntityShares,
} from "@/lib/competitors";
import type { Run } from "@/lib/run-fields";

export function Competitors({
  runs,
  brand,
  hasActivePrompts,
}: {
  runs: Run[];
  brand: BrandSettings;
  hasActivePrompts: boolean;
}) {
  const brandNames = brandAliases(brand);
  const competitors = brand.competitors;
  const entities = landscapeEntities(brandNames, competitors);
  const names = entities.map((entity) => entity.label);
  const colors = entityColorsByName(brand, competitors);
  const shares = overallEntityShares(runs, entities);
  const samples = competitorSamplesOf(runs, entities);
  const [focusNames, setFocusNames] = useState<string[]>([]);
  const [stickyHeight, setStickyHeight] = useState<number | undefined>(
    undefined,
  );

  useLayoutEffect(() => {
    const panel = document.querySelector("[data-app-panel]");
    if (!(panel instanceof HTMLElement)) return;
    const mobile = window.matchMedia("(max-width: 720px)");

    const update = () => {
      if (mobile.matches) {
        setStickyHeight(undefined);
        return;
      }
      const computed = getComputedStyle(panel);
      const pad =
        (Number.parseFloat(computed.paddingTop) || 0) +
        (Number.parseFloat(computed.paddingBottom) || 0);
      setStickyHeight(Math.max(240, Math.round(panel.clientHeight - pad)));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(panel);
    mobile.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      mobile.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const setupRequirements = [
    {
      label: "Set your brand name",
      done: brandNames.length > 0,
      href: "/settings/brand",
    },
    {
      label: "Add active prompts",
      done: hasActivePrompts,
      href: "/prompts",
    },
    {
      label: "Run Brand Visibility",
      done: runs.length > 0,
      href: "/dashboard/visibility",
    },
    {
      label: "Add competitors",
      done: competitors.length > 0,
      href: "/settings/competitors",
    },
  ];
  const chartRequirements = setupRequirements;

  function toggleFocus(name: string) {
    setFocusNames((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  }

  if (names.length === 0) {
    return (
      <section className={styles.card}>
        <div className={comp.emptyStepsCard}>
          <ActionRequirementsGuide
            action="see competitors"
            requirements={setupRequirements}
            tone="onLight"
          />
        </div>
      </section>
    );
  }

  return (
    <div className={comp.dashboardFill}>
      <div className={comp.leftColumn}>
        <section className={`${styles.card} ${comp.shareCard}`}>
          <h2 className={styles.cardTitle}>Share of Voice</h2>
          <ShareOfVoiceTable
            shares={shares}
            names={names}
            colors={colors}
            brandName={brandNames[0]}
            focusNames={focusNames}
            onToggleFocus={toggleFocus}
          />
        </section>

        <section className={`${styles.card} ${comp.pieCard}`}>
          <h2 className={styles.cardTitle}>Competitor Distribution</h2>
          <ShareOfVoicePie
            shares={shares}
            names={names}
            colors={colors}
            brandName={brandNames[0]}
            focusNames={focusNames}
            onToggleFocus={toggleFocus}
          />
        </section>
      </div>

      <div className={comp.chartSlot}>
        <section
          className={`${styles.card} ${comp.chartCard}`}
          style={stickyHeight ? { height: stickyHeight } : undefined}
        >
          <h2 className={styles.cardTitle}>Competitor Visibility</h2>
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
                  className={comp.shareSwatch}
                  style={{
                    background: colorForName(name, names, colors),
                  }}
                />
                {name}
              </button>
            ))}
          </div>
          <div className={comp.chartBody}>
            {samples.length === 0 ? (
              <div className={comp.emptyStepsCard}>
                <ActionRequirementsGuide
                  action="see the chart"
                  requirements={chartRequirements}
                  tone="onLight"
                />
              </div>
            ) : (
              <CompetitorChart
                samples={samples}
                names={names}
                colors={colors}
                focusNames={focusNames}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
