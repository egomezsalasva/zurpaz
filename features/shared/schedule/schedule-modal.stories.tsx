import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ScheduleModal } from "@/features/shared/schedule/schedule-modal";
import type { ScheduleCadence } from "@/features/shared/schedule/schedule";

function ScheduleModalDemo({
  initial = "daily" as ScheduleCadence,
  copy = "Choose how often active prompts should run.",
}: {
  initial?: ScheduleCadence;
  copy?: string;
}) {
  const [value, setValue] = useState<ScheduleCadence>(initial);
  const [open, setOpen] = useState(true);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}>
        Open schedule
      </button>
    );
  }

  return (
    <ScheduleModal
      copy={copy}
      value={value}
      onChange={setValue}
      onClose={() => setOpen(false)}
      onSave={() => setOpen(false)}
    />
  );
}

const meta = {
  title: "Shared/ScheduleModal",
  component: ScheduleModalDemo,
} satisfies Meta<typeof ScheduleModalDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WeeklySelected: Story = {
  args: {
    initial: "weekly",
  },
};

export const SourcesCopy: Story = {
  args: {
    copy: "Choose how often to discover more sources.",
  },
};
