"use client";

import styles from "@/features/dashboard/competitors/competitors.module.css";
import {
  closestShareOfVoiceRows,
  colorForName,
  formatNameShare,
  type NameShare,
} from "@/lib/brand/competitors";

export function ShareOfVoiceTable({
  shares,
  names,
  colors,
  brandName,
  focusNames,
  onToggleFocus,
  expanded,
  onExpandedChange,
}: {
  shares: NameShare[];
  names: string[];
  colors?: Record<string, string>;
  brandName?: string;
  focusNames: string[];
  onToggleFocus: (name: string) => void;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
}) {
  const { above, preview, below, extra } = closestShareOfVoiceRows(
    shares,
    brandName,
    4,
  );

  return (
    <div className={styles.shareAccordion}>
      <table className={styles.shareTable}>
        <thead>
          <tr>
            <th scope="col">Company</th>
            <th scope="col">Share of Voice</th>
          </tr>
        </thead>
        {above.length === 0 ? (
          <tbody>
            {preview.map((share) => (
              <ShareRow
                key={share.name}
                share={share}
                names={names}
                colors={colors}
                brandName={brandName}
                active={focusNames.includes(share.name)}
                onToggleFocus={onToggleFocus}
              />
            ))}
          </tbody>
        ) : null}
      </table>

      {above.length > 0 ? (
        <>
          <div
            className={
              expanded ? styles.pieLegendPanelOpen : styles.pieLegendPanel
            }
            id="share-of-voice-above"
            aria-hidden={!expanded}
          >
            <div className={styles.pieLegendPanelInner}>
              <table className={styles.shareTableExtra}>
                <tbody>
                  {above.map((share) => (
                    <ShareRow
                      key={share.name}
                      share={share}
                      names={names}
                      colors={colors}
                      brandName={brandName}
                      active={focusNames.includes(share.name)}
                      onToggleFocus={onToggleFocus}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <table className={styles.shareTableExtra}>
            <tbody>
              {preview.map((share) => (
                <ShareRow
                  key={share.name}
                  share={share}
                  names={names}
                  colors={colors}
                  brandName={brandName}
                  active={focusNames.includes(share.name)}
                  onToggleFocus={onToggleFocus}
                />
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {below.length > 0 ? (
        <div
          className={
            expanded ? styles.pieLegendPanelOpen : styles.pieLegendPanel
          }
          id="share-of-voice-below"
          aria-hidden={!expanded}
        >
          <div className={styles.pieLegendPanelInner}>
            <table className={styles.shareTableExtra}>
              <tbody>
                {below.map((share) => (
                  <ShareRow
                    key={share.name}
                    share={share}
                    names={names}
                    colors={colors}
                    brandName={brandName}
                    active={focusNames.includes(share.name)}
                    onToggleFocus={onToggleFocus}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {extra.length > 0 ? (
        <button
          type="button"
          className={styles.pieLegendToggle}
          aria-expanded={expanded}
          aria-controls={[
            above.length > 0 ? "share-of-voice-above" : null,
            below.length > 0 ? "share-of-voice-below" : null,
          ]
            .filter(Boolean)
            .join(" ")}
          aria-label={
            expanded ? "Hide other competitors" : "Show all competitors"
          }
          onClick={() => onExpandedChange(!expanded)}
        >
          <span
            className={
              expanded ? styles.pieLegendChevronOpen : styles.pieLegendChevron
            }
            aria-hidden
          >
            <ShareExpandChevron />
          </span>
        </button>
      ) : null}
    </div>
  );
}

function ShareRow({
  share,
  names,
  colors,
  brandName,
  active,
  onToggleFocus,
}: {
  share: NameShare;
  names: string[];
  colors?: Record<string, string>;
  brandName?: string;
  active: boolean;
  onToggleFocus: (name: string) => void;
}) {
  const isBrand = Boolean(brandName && share.name === brandName);
  return (
    <tr
      className={active ? styles.shareRowActive : styles.shareRow}
      onClick={() => onToggleFocus(share.name)}
    >
      <td>
        <span className={styles.shareCompany}>
          <span
            className={isBrand ? styles.shareSwatchDiamond : styles.shareSwatch}
            style={{
              background: colorForName(share.name, names, colors),
            }}
          />
          {share.name}
        </span>
      </td>
      <td className={styles.shareValue}>{formatNameShare(share)}</td>
    </tr>
  );
}

function ShareExpandChevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M3.5 5.25 7 8.75l3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
