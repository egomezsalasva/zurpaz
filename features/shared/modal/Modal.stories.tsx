import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Modal } from "@/features/shared/modal/Modal";
import shared from "@/features/shared/shared.module.css";

function ModalDemo({
  title = "Example modal",
  copy = "This is the shared modal shell used by schedule and other pickers.",
  withActions = true,
}: {
  title?: string;
  copy?: string;
  withActions?: boolean;
}) {
  const [open, setOpen] = useState(true);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}>
        Open modal
      </button>
    );
  }

  return (
    <Modal
      title={title}
      titleId="shared-modal-demo"
      copy={copy}
      onClose={() => setOpen(false)}
      actions={
        withActions ? (
          <>
            <button
              type="button"
              className={shared.modalSecondary}
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={shared.modalPrimary}
              onClick={() => setOpen(false)}
            >
              Confirm
            </button>
          </>
        ) : undefined
      }
    >
      <p style={{ margin: 0, fontSize: 14 }}>
        Optional body content goes here.
      </p>
    </Modal>
  );
}

const meta = {
  title: "Shared/Modal",
  component: ModalDemo,
} satisfies Meta<typeof ModalDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithoutActions: Story = {
  args: {
    withActions: false,
  },
};
