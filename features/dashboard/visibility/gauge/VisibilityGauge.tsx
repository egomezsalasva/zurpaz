import styles from "@/features/dashboard/visibility/visibility.module.css";
import { type EngineShare, formatShare } from "@/lib/visibility/visibility";

const GAUGE_TICKS = [0, 20, 40, 60, 80, 100] as const;

const GAUGE_RED = [225, 29, 72] as const;
const GAUGE_YELLOW = [234, 179, 8] as const;
const GAUGE_GREEN = [22, 163, 74] as const;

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
  const fillColor = gaugeFillColor(clamped);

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
            d={arc}
            fill="none"
            stroke={fillColor}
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

/** Solid fill: red at 0%, yellow at 50%, green at 100%. */
function gaugeFillColor(percent: number): string {
  const t = Math.min(100, Math.max(0, percent)) / 100;
  const [from, to, local] =
    t <= 0.5
      ? [GAUGE_RED, GAUGE_YELLOW, t / 0.5]
      : [GAUGE_YELLOW, GAUGE_GREEN, (t - 0.5) / 0.5];
  const r = Math.round(from[0] + (to[0] - from[0]) * local);
  const g = Math.round(from[1] + (to[1] - from[1]) * local);
  const b = Math.round(from[2] + (to[2] - from[2]) * local);
  return `rgb(${r} ${g} ${b})`;
}
