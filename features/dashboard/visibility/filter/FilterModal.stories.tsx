import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FilterModal } from "@/features/dashboard/visibility/filter/FilterModal";
import {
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

  return (
    <FilterModal
      draftFilter={draftFilter}
      draftSampleCount={draftSampleCount}
      onDraftFilterChange={setDraftFilter}
      onDraftSampleCountChange={setDraftSampleCount}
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

export const LastWeek: Story = {
  args: {
    initialFilter: { kind: "lastDays", days: 7 },
  },
};
