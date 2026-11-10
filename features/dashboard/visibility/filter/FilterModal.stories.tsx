import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FilterModal } from "@/features/dashboard/visibility/filter/FilterModal";
import {
  DEFAULT_DAY_FILTER,
  DEFAULT_SAMPLE_FILTER,
  type VisibilityFilter,
} from "@/features/dashboard/visibility/filter/visibility-filter";

function FilterModalDemo({
  initialFilter = {
    kind: "lastSamples" as const,
    count: DEFAULT_SAMPLE_FILTER,
  },
}: {
  initialFilter?: VisibilityFilter;
}) {
  const [draftFilter, setDraftFilter] = useState(initialFilter);
  const [draftSampleCount, setDraftSampleCount] = useState(
    initialFilter.kind === "lastSamples"
      ? String(initialFilter.count)
      : String(DEFAULT_SAMPLE_FILTER),
  );
  const [draftDayCount, setDraftDayCount] = useState(
    initialFilter.kind === "lastDays"
      ? String(initialFilter.days)
      : String(DEFAULT_DAY_FILTER),
  );

  return (
    <FilterModal
      draftFilter={draftFilter}
      draftSampleCount={draftSampleCount}
      draftDayCount={draftDayCount}
      onDraftFilterChange={setDraftFilter}
      onDraftSampleCountChange={setDraftSampleCount}
      onDraftDayCountChange={setDraftDayCount}
      onClose={() => undefined}
      onApply={() => undefined}
    />
  );
}

const meta = {
  title: "Visibility/FilterModal",
  component: FilterModalDemo,
} satisfies Meta<typeof FilterModalDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LastRuns: Story = {};

export const LastDays: Story = {
  args: {
    initialFilter: { kind: "lastDays", days: DEFAULT_DAY_FILTER },
  },
};
