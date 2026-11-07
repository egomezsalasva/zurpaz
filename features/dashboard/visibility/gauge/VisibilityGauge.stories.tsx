import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { VisibilityGauge } from "@/features/dashboard/visibility/gauge/VisibilityGauge";
import type { EngineShare } from "@/lib/visibility";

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

export const Zero: Story = {
  args: {
    share: share(0, 10),
  },
};

export const Mid: Story = {
  args: {
    share: share(5, 10),
  },
};

export const Full: Story = {
  args: {
    share: share(10, 10),
  },
};
