import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { VisibilityGauge } from "@/features/dashboard/visibility/gauge/VisibilityGauge";
import type { EngineShare } from "@/lib/visibility/visibility";

const meta = {
  title: "Visibility/Gauge",
  component: VisibilityGauge,
} satisfies Meta<typeof VisibilityGauge>;

export default meta;
type Story = StoryObj<typeof meta>;

function share(mentioned: number, total: number): EngineShare {
  return { mentioned, total };
}

export const Empty: Story = {
  args: {
    share: share(0, 0),
  },
};

export const At0: Story = {
  name: "0% red",
  args: {
    share: share(0, 10),
  },
};

export const At25: Story = {
  name: "25% orange",
  args: {
    share: share(1, 4),
  },
};

export const At50: Story = {
  name: "50% yellow",
  args: {
    share: share(5, 10),
  },
};

export const At75: Story = {
  name: "75% yellow-green",
  args: {
    share: share(3, 4),
  },
};

export const At100: Story = {
  name: "100% green",
  args: {
    share: share(10, 10),
  },
};

export const ColorScale: Story = {
  name: "Color scale",
  args: { share: share(0, 10) },
  render: () => (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        gap: 24,
        alignItems: "end",
      }}
    >
      {(
        [
          ["0%", share(0, 10)],
          ["25%", share(1, 4)],
          ["50%", share(5, 10)],
          ["75%", share(3, 4)],
          ["100%", share(10, 10)],
        ] as const
      ).map(([label, value]) => (
        <div key={label}>
          <p style={{ margin: "0 0 8px", textAlign: "center", fontSize: 13 }}>
            {label}
          </p>
          <VisibilityGauge share={value} />
        </div>
      ))}
    </div>
  ),
};
