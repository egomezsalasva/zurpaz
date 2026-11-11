"use client";

import styles from "@/features/dashboard/competitors/competitors.module.css";
import {
  colorForName,
  formatNameShare,
  type NameShare,
} from "@/lib/competitors";

export function ShareOfVoiceTable({
  shares,
  names,
  brandColors,
  focusNames,
  onToggleFocus,
}: {
  shares: NameShare[];
  names: string[];
  brandColors?: Record<string, string>;
  focusNames: string[];
  onToggleFocus: (name: string) => void;
}) {
  return (
    <table className={styles.shareTable}>
      <thead>
        <tr>
          <th scope="col">Company</th>
          <th scope="col">Share of voice</th>
        </tr>
      </thead>
      <tbody>
        {shares.map((share) => {
          const active = focusNames.includes(share.name);
          return (
            <tr
              key={share.name}
              className={active ? styles.shareRowActive : styles.shareRow}
              onClick={() => onToggleFocus(share.name)}
            >
              <td>
                <span className={styles.shareCompany}>
                  <span
                    className={styles.shareSwatch}
                    style={{
                      background: colorForName(share.name, names, brandColors),
                    }}
                  />
                  {share.name}
                </span>
              </td>
              <td className={styles.shareValue}>{formatNameShare(share)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
