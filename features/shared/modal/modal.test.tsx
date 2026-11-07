/** @vitest-environment jsdom */

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Modal } from "@/features/shared/modal/modal";

afterEach(() => {
  cleanup();
});

describe("Modal", () => {
  it("calls onClose when Escape is pressed", () => {
    const onClose = vi.fn();

    render(
      <Modal title="Example" titleId="modal-escape" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not call onClose on Escape when closeDisabled", () => {
    const onClose = vi.fn();

    render(
      <Modal
        title="Busy"
        titleId="modal-escape-disabled"
        onClose={onClose}
        closeDisabled
      >
        <p>Body</p>
      </Modal>,
    );

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onClose).not.toHaveBeenCalled();
  });
});
