import { type EngineShare, formatShare } from "@/lib/visibility";
import styles from "@/features/dashboard/visibility/visibility.module.css";

const GAUGE_TICKS = [0, 20, 40, 60, 80, 100] as const;

export function VisibilityGauge({ share }: { share: EngineShare }) {
  const pct = share.total === 0 ? null : (share.mentioned / share.total) * 100;
  const clamped = pct === null ? 0 : Math.min(100, Math.max(0, pct));
  const cx = 160;
  const cy = 158;
  const r = 112;
  const stroke = 18;
  const labelR = r + 28;
  const trackLen = Math.PI * r;
  const fillLen = (clamped / 100) * trackLen;
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  return (
    <div className={styles.gauge}>
      <svg
        className={styles.gaugeSvg}
        viewBox="0 0 320 186"
        role="img"
        aria-label={
          pct === null
            ? "Brand visibility unavailable"
            : `Brand visibility ${formatShare(share)}`
        }
      >
        <path
          className={styles.gaugeTrack}
          d={arc}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        {clamped > 0 ? (
          <path
            className={styles.gaugeFill}
            d={arc}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${fillLen} ${trackLen}`}
          />
        ) : null}
        {GAUGE_TICKS.map((tick) => {
          const tickAngle = Math.PI * (1 - tick / 100);
          const x = cx + Math.cos(tickAngle) * labelR;
          const y = cy - Math.sin(tickAngle) * labelR;
          return (
            <text
              key={tick}
              className={styles.gaugeTick}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {tick}%
            </text>
          );
        })}
      </svg>
      <div className={styles.gaugeCenter}>
        <p className={styles.gaugeValue}>{formatShare(share)}</p>
      </div>
    </div>
  );
}
