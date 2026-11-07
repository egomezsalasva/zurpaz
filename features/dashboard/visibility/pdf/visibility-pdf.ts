import { timeLabel } from "@/features/shared/dates/date-format";
import {
  filterLabel,
  type VisibilityFilter,
} from "@/features/dashboard/visibility/filter/visibility-filter";
import { ENGINES, engineLabel, type Run } from "@/lib/run-fields";
import {
  type EngineShare,
  formatShare,
  type SamplePoint,
  shareOf,
} from "@/lib/visibility";

export type PdfExportOptions = {
  overall: boolean;
  engines: boolean;
  trend: boolean;
};

export const DEFAULT_PDF_OPTIONS: PdfExportOptions = {
  overall: true,
  engines: true,
  trend: true,
};

export const PDF_EXPORT_OPTIONS: {
  key: keyof PdfExportOptions;
  label: string;
  hint: string;
}[] = [
  {
    key: "overall",
    label: "Overall visibility",
    hint: "Share of voice for the current filter",
  },
  {
    key: "engines",
    label: "Engine breakdown",
    hint: "ChatGPT, Perplexity, and Gemini scores",
  },
  {
    key: "trend",
    label: "Visibility trend",
    hint: "Sample-by-sample history",
  },
];

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function downloadVisibilityPdf({
  brandName,
  filter,
  options,
  overall,
  scopedRuns,
  samples,
}: {
  brandName: string;
  filter: VisibilityFilter;
  options: PdfExportOptions;
  overall: EngineShare;
  scopedRuns: Run[];
  samples: SamplePoint[];
}): boolean {
  const sections: string[] = [];

  if (options.overall) {
    sections.push(`
      <section>
        <h2>Overall visibility</h2>
        <p class="score">${escapeHtml(formatShare(overall))}</p>
        <p>${overall.mentioned} of ${overall.total} answers mentioned the brand.</p>
      </section>
    `);
  }

  if (options.engines) {
    sections.push(`
      <section>
        <h2>Engine breakdown</h2>
        <ul>
          ${ENGINES.map((engine) => {
            const share = shareOf(scopedRuns, engine);
            return `<li><strong>${escapeHtml(engineLabel(engine))}</strong> — ${escapeHtml(formatShare(share))} (${share.mentioned}/${share.total})</li>`;
          }).join("")}
        </ul>
      </section>
    `);
  }

  if (options.trend) {
    sections.push(`
      <section>
        <h2>Visibility trend</h2>
        ${
          samples.length === 0
            ? "<p>No samples in this filter.</p>"
            : `<table>
                <thead>
                  <tr>
                    <th>Sample</th>
                    <th>Overall</th>
                    ${ENGINES.map((engine) => `<th>${escapeHtml(engineLabel(engine))}</th>`).join("")}
                  </tr>
                </thead>
                <tbody>
                  ${samples
                    .map((sample) => {
                      const sampleRuns = scopedRuns.filter(
                        (run) => run.sampleId === sample.sampleId,
                      );
                      return `<tr>
                        <td>${escapeHtml(timeLabel.format(new Date(sample.startedAt)))} UTC</td>
                        <td>${escapeHtml(formatShare(shareOf(sampleRuns)))}</td>
                        ${ENGINES.map((engine) => {
                          const point = sample[engine];
                          return `<td>${escapeHtml(formatShare(point))}</td>`;
                        }).join("")}
                      </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>`
        }
      </section>
    `);
  }

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(brandName)} visibility</title>
    <style>
      body { font-family: Georgia, "Times New Roman", serif; color: #111; margin: 32px; line-height: 1.45; }
      h1 { font-size: 28px; margin: 0 0 8px; }
      h2 { font-size: 18px; margin: 28px 0 10px; }
      h3 { font-size: 14px; margin: 18px 0 6px; }
      p, li { font-size: 13px; }
      .meta, .sub { color: #555; font-size: 12px; margin: 0 0 18px; }
      .score { font-size: 36px; font-weight: 700; margin: 0 0 8px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border-bottom: 1px solid #ddd; text-align: left; padding: 8px 6px; }
      pre { white-space: pre-wrap; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; background: #f6f6f6; padding: 10px; border-radius: 6px; }
      article { break-inside: avoid; margin-bottom: 16px; }
      @media print { body { margin: 0; } }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(brandName)} visibility</h1>
    <p class="sub">Filter: ${escapeHtml(filterLabel(filter))} · Generated ${escapeHtml(timeLabel.format(new Date()))} UTC</p>
    ${sections.join("")}
  </body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
  return true;
}
