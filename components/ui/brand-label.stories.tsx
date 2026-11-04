import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { BrandLabel } from "./brand-label";

const meta = {
  title: "UI/BrandLabel",
  component: BrandLabel,
} satisfies Meta<typeof BrandLabel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: "21 Analytics",
  },
};
