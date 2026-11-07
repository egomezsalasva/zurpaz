import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PdfModal } from "@/features/dashboard/visibility/pdf/PdfModal";
import {
  DEFAULT_PDF_OPTIONS,
  type PdfExportOptions,
} from "@/features/dashboard/visibility/pdf/visibility-pdf";

function PdfModalDemo({
  initialOptions = DEFAULT_PDF_OPTIONS,
}: {
  initialOptions?: PdfExportOptions;
}) {
  const [draftOptions, setDraftOptions] = useState(initialOptions);

  return (
    <PdfModal
      filterSummary="Last 5 runs"
      draftOptions={draftOptions}
      onDraftOptionsChange={setDraftOptions}
      onClose={() => undefined}
      onDownload={() => undefined}
    />
  );
}

const meta = {
  title: "Visibility/PdfModal",
  component: PdfModalDemo,
} satisfies Meta<typeof PdfModalDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OverallOnly: Story = {
  args: {
    initialOptions: { overall: true, engines: false, trend: false },
  },
};
