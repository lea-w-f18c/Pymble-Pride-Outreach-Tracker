import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog } from "./Dialog";

afterEach(cleanup);

function open(onClose = vi.fn()) {
  render(
    <>
      <button>Opener</button>
      <Dialog title="Edit thing" onClose={onClose} footer={<button>Save</button>}>
        <input aria-label="Field" />
        <p>Body text</p>
      </Dialog>
    </>,
  );
  return onClose;
}

describe("Dialog", () => {
  it("has a labelled header, a body and a footer", () => {
    open();
    const dialog = screen.getByRole("dialog", { name: "Edit thing" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.querySelector(".dialog-head")).toBeTruthy();
    expect(dialog.querySelector(".dialog-body")?.textContent).toContain("Body text");
    expect(dialog.querySelector(".dialog-foot")?.textContent).toBe("Save");
  });

  it("closes from the close button", () => {
    const onClose = open();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape", () => {
    const onClose = open();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close when the area around it, or the dialog itself, is clicked", () => {
    const onClose = open();
    const backdrop = document.querySelector(".dialog-backdrop");
    if (!backdrop) throw new Error("no backdrop");
    fireEvent.click(backdrop);
    fireEvent.mouseDown(backdrop);
    fireEvent.pointerDown(backdrop);
    fireEvent.click(screen.getByRole("dialog"));
    fireEvent.click(screen.getByText("Body text"));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("does not close on other keys", () => {
    const onClose = open();
    fireEvent.keyDown(document, { key: "Enter" });
    fireEvent.keyDown(document, { key: "a" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps Tab inside the dialog", () => {
    open();
    const save = screen.getByRole("button", { name: "Save" });
    save.focus();
    fireEvent.keyDown(save, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document.activeElement ?? document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(save);
  });
});
