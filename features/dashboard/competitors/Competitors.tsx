"use client";

import { useLayoutEffect, useState } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { CompetitorChart } from "@/features/dashboard/competitors/chart/CompetitorChart";
import comp from "@/features/dashboard/competitors/competitors.module.css";
import { ShareOfVoicePie } from "@/features/dashboard/competitors/share/ShareOfVoicePie";
import { ShareOfVoiceTable } from "@/features/dashboard/competitors/share/ShareOfVoiceTable";
import { FilterIcon } from "@/features/dashboard/visibility/icons/FilterIcon";
import vis from "@/features/dashboard/visibility/visibility.module.css";
import { ActionRequirementsGuide } from "@/features/shared/ActionRequirementsGuide";
import { FilterModal } from "@/features/shared/runs-filter/FilterModal";
import {
  DEFAULT_DAY_FILTER,
  DEFAULT_SAMPLE_FILTER,
  filterLabel,
  filterRuns,
  type RunsFilter,
  sampleDateRangeOf,
} from "@/features/shared/runs-filter/runs-filter";
import { type BrandSettings, brandAliases } from "@/lib/brand/brand-fields";
import {
  closestShareOfVoiceRows,
  colorForName,
  competitorSamplesOf,
  entityColorsByName,
  landscapeEntities,
  overallEntityShares,
} from "@/lib/brand/competitors";
import { ENGINE_LOGOS } from "@/lib/models";
import {
  ENGINES,
  type Engine,
  engineLabel,
  type Run,
} from "@/lib/runs/run-fields";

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
  const [filter, setFilter] = useState<RunsFilter>({
    kind: "lastSamples",
    count: DEFAULT_SAMPLE_FILTER,
  });
  const [draftFilter, setDraftFilter] = useState<RunsFilter>({
    kind: "lastSamples",
    count: DEFAULT_SAMPLE_FILTER,
  });
  const [draftSampleCount, setDraftSampleCount] = useState(
    String(DEFAULT_SAMPLE_FILTER),
  );
  const [draftDayCount, setDraftDayCount] = useState(
    String(DEFAULT_DAY_FILTER),
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [engines, setEngines] = useState<Engine[]>([]);
  const [draftEngines, setDraftEngines] = useState<Engine[]>([]);
  const scopedRuns = filterRuns(runs, filter);
  const engineScopedRuns =
    engines.length === 0
      ? scopedRuns
      : scopedRuns.filter((run) => engines.includes(run.engine));
  const shares = overallEntityShares(engineScopedRuns, entities);
  const samples = competitorSamplesOf(engineScopedRuns, entities);
  const sampleDateRange = sampleDateRangeOf(samples);
  const [focusNames, setFocusNames] = useState<string[]>([]);
  const [shareExpanded, setShareExpanded] = useState(false);
  const [stickyHeight, setStickyHeight] = useState<number | undefined>(
    undefined,
  );
  // Wait until panel height is applied so the fill chart doesn't mount short then jump.
  const [chartSized, setChartSized] = useState(false);
  const { extra: shareExtra } = closestShareOfVoiceRows(
    shares,
    brandNames[0],
    4,
  );
  const mutedChartNames =
    !shareExpanded && shareExtra.length > 0
      ? shareExtra.map((share) => share.name)
      : [];
  const brandLabel = brandNames[0];
  const legendNames = [
    ...(brandLabel && shares.some((share) => share.name === brandLabel)
      ? [brandLabel]
      : []),
    ...shares.map((share) => share.name).filter((name) => name !== brandLabel),
  ];

  useLayoutEffect(() => {
    const panel = document.querySelector("[data-app-panel]");
    if (!(panel instanceof HTMLElement)) {
      setChartSized(true);
      return;
    }
    const mobile = window.matchMedia("(max-width: 720px)");

    const update = () => {
      if (mobile.matches) {
        setStickyHeight(undefined);
        setChartSized(true);
        return;
      }
      const computed = getComputedStyle(panel);
      const pad =
        (Number.parseFloat(computed.paddingTop) || 0) +
        (Number.parseFloat(computed.paddingBottom) || 0);
      setStickyHeight(Math.max(240, Math.round(panel.clientHeight - pad)));
      setChartSized(true);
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
    const activating = !focusNames.includes(name);
    if (activating && mutedChartNames.includes(name)) {
      setShareExpanded(true);
    }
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
            expanded={shareExpanded}
            onExpandedChange={setShareExpanded}
          />
        </section>

        <section className={`${styles.card} ${comp.pieCard}`}>
          <h2 className={styles.cardTitle}>Competitor Distribution</h2>
          <ShareOfVoicePie
            shares={shares}
            names={names}
            colors={colors}
            brandName={brandNames[0]}
          />
        </section>
      </div>

      <div className={comp.chartSlot}>
        <section
          className={`${styles.card} ${comp.chartCard}`}
          style={stickyHeight ? { height: stickyHeight } : undefined}
        >
          <div className={comp.chartHeader}>
            <h2 className={`${styles.cardTitle} ${comp.chartTitle}`}>
              Competitor Visibility
            </h2>
            <div className={comp.chartHeaderActions}>
              {engines.length > 0
                ? ENGINES.filter((engine) => engines.includes(engine)).map(
                    (engine) => (
                      <span key={engine} className={comp.enginePill}>
                        <span
                          className={
                            engine === "chatgpt"
                              ? `${comp.enginePillLogo} ${comp.enginePillLogoChatgpt}`
                              : engine === "perplexity"
                                ? `${comp.enginePillLogo} ${comp.enginePillLogoPerplexity}`
                                : `${comp.enginePillLogo} ${comp.enginePillLogoGemini}`
                          }
                          style={{
                            WebkitMaskImage: `url(${ENGINE_LOGOS[engine]})`,
                            maskImage: `url(${ENGINE_LOGOS[engine]})`,
                          }}
                          aria-hidden
                        />
                        {engineLabel(engine)}
                      </span>
                    ),
                  )
                : null}
              <p className={comp.chartFilterPill}>
                {filterLabel(filter, new Date(), sampleDateRange)}
              </p>
              <button
                type="button"
                className={`${vis.filterButton} ${comp.chartFilterButton}`}
                onClick={() => {
                  setDraftFilter(filter);
                  setDraftSampleCount(
                    filter.kind === "lastSamples"
                      ? String(filter.count)
                      : String(DEFAULT_SAMPLE_FILTER),
                  );
                  setDraftDayCount(
                    filter.kind === "lastDays" &&
                      filter.days !== 7 &&
                      filter.days !== 14 &&
                      filter.days !== 30
                      ? String(filter.days)
                      : String(DEFAULT_DAY_FILTER),
                  );
                  setDraftEngines(engines);
                  setFilterOpen(true);
                }}
                aria-label="Filter runs"
                title="Filter runs"
              >
                <FilterIcon />
              </button>
            </div>
          </div>
          <div className={styles.legend}>
            {legendNames.map((name) => {
              const muted = mutedChartNames.includes(name);
              const isBrand = Boolean(brandLabel && name === brandLabel);
              return (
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
                    className={
                      isBrand ? comp.shareSwatchDiamond : comp.shareSwatch
                    }
                    style={{
                      background: muted
                        ? `color-mix(in srgb, ${colorForName(name, names, colors)} 20%, var(--color-bg))`
                        : colorForName(name, names, colors),
                    }}
                  />
                  <span style={muted ? { opacity: 0.55 } : undefined}>
                    {name}
                  </span>
                </button>
              );
            })}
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
            ) : chartSized ? (
              <CompetitorChart
                samples={samples}
                names={names}
                colors={colors}
                brandName={brandLabel}
                focusNames={focusNames}
                mutedNames={mutedChartNames}
              />
            ) : null}
          </div>
        </section>
      </div>

      {filterOpen ? (
        <FilterModal
          draftFilter={draftFilter}
          draftSampleCount={draftSampleCount}
          draftDayCount={draftDayCount}
          draftEngines={draftEngines}
          onDraftFilterChange={setDraftFilter}
          onDraftSampleCountChange={setDraftSampleCount}
          onDraftDayCountChange={setDraftDayCount}
          onDraftEnginesChange={setDraftEngines}
          onClose={() => setFilterOpen(false)}
          onApply={(next) => {
            setFilter(next);
            setEngines(draftEngines);
            setFilterOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
