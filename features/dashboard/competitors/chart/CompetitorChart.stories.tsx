import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { CompetitorChart } from "@/features/dashboard/competitors/chart/CompetitorChart";
import type { CompetitorSample } from "@/lib/brand/competitors";

const NAMES = ["Acme", "Globex", "Initech"] as const;

function fixtureSamples(): CompetitorSample[] {
  return [
    {
      sampleId: "s1",
      startedAt: "2026-11-01T10:00:00.000Z",
      total: 6,
      rates: {
        Acme: { mentioned: 3, total: 6 },
        Globex: { mentioned: 2, total: 6 },
        Initech: { mentioned: 1, total: 6 },
      },
    },
    {
      sampleId: "s2",
      startedAt: "2026-11-02T10:00:00.000Z",
      total: 6,
      rates: {
        Acme: { mentioned: 4, total: 6 },
        Globex: { mentioned: 3, total: 6 },
        Initech: { mentioned: 2, total: 6 },
      },
    },
    {
      sampleId: "s3",
      startedAt: "2026-11-03T10:00:00.000Z",
      total: 6,
      rates: {
        Acme: { mentioned: 5, total: 6 },
        Globex: { mentioned: 2, total: 6 },
        Initech: { mentioned: 3, total: 6 },
      },
    },
  ];
}

function CompetitorChartDemo({
  focusNames = [] as string[],
}: {
  focusNames?: string[];
}) {
  const samples = fixtureSamples();
  const [focus, setFocus] = useState(focusNames);
  const names = [...NAMES];

  return (
    <div style={{ maxWidth: 720, padding: 16 }}>
      <div style={{ display: "flex", gap: 12, marginBottom: 12 }}>
        {names.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() =>
              setFocus((current) =>
                current.includes(name)
                  ? current.filter((item) => item !== name)
                  : [...current, name],
              )
            }
          >
            {focus.includes(name) ? `• ${name}` : name}
          </button>
        ))}
      </div>
      <CompetitorChart samples={samples} names={names} focusNames={focus} />
    </div>
  );
}

const meta = {
  title: "Competitors/CompetitorChart",
  component: CompetitorChartDemo,
} satisfies Meta<typeof CompetitorChartDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FocusAcme: Story = {
  args: {
    focusNames: ["Acme"],
  },
};
