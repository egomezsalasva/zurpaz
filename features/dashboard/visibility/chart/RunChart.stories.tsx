import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { RunChart } from "@/features/dashboard/visibility/chart/RunChart";
import type { Engine, Run } from "@/lib/runs/run-fields";

function fixtureRuns(): Run[] {
  const samples = [
    {
      id: "s1",
      at: "2026-11-01T10:00:00.000Z",
      rates: { chatgpt: 2, perplexity: 1, gemini: 3 },
    },
    {
      id: "s2",
      at: "2026-11-02T10:00:00.000Z",
      rates: { chatgpt: 3, perplexity: 2, gemini: 2 },
    },
    {
      id: "s3",
      at: "2026-11-03T10:00:00.000Z",
      rates: { chatgpt: 4, perplexity: 3, gemini: 4 },
    },
  ] as const;

  return samples.flatMap((sample) =>
    (["chatgpt", "perplexity", "gemini"] as const).flatMap((engine) => {
      const total = 5;
      const mentioned = sample.rates[engine];
      return Array.from({ length: total }, (_, index) => ({
        id: `${sample.id}-${engine}-${index}`,
        promptId: `p${index}`,
        promptText: `Prompt ${index}`,
        country: "US",
        language: "en" as const,
        engine,
        sampleId: sample.id,
        status: "ok" as const,
        answer: "demo answer",
        mentioned: index < mentioned,
        searched: true,
        createdAt: sample.at,
        error: "",
        costUsd: 0.01,
        costSource: "billed" as const,
        feeUsd: 0,
        potentialCompetitors: null,
        model: `${engine}-demo`,
        citations: [],
      }));
    }),
  );
}

function RunChartDemo({
  focusEngines = [] as Engine[],
}: {
  focusEngines?: Engine[];
}) {
  const runs = fixtureRuns();
  const [activeSampleId, setActiveSampleId] = useState("s3");
  return (
    <div style={{ maxWidth: 720, padding: 16 }}>
      <RunChart
        runs={runs}
        activeSampleId={activeSampleId}
        focusEngines={focusEngines}
        onSelectSample={setActiveSampleId}
      />
    </div>
  );
}

const meta = {
  title: "Visibility/RunChart",
  component: RunChartDemo,
} satisfies Meta<typeof RunChartDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FocusChatgpt: Story = {
  args: {
    focusEngines: ["chatgpt"],
  },
};
