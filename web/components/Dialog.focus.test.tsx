import { render, screen } from "@testing-library/preact";
import { expect, it } from "vitest";
import { Dialog } from "./Dialog";

// Kept in its own file: it checks page-wide state (focus, the scroll lock) and needs a clean page.
it("starts on the first field, locks page scrolling and gives focus back when it goes away", () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const view = render(
    <Dialog title="T" onClose={() => undefined}>
      <input aria-label="First" />
    </Dialog>,
  );
  expect(document.activeElement).toBe(screen.getByLabelText("First"));
  expect(document.body.classList.contains("dialog-open")).toBe(true);

  // Taken off the page the way the app does it (rendered conditionally), not via unmount().
  view.rerender(<p>closed</p>);
  expect(document.body.classList.contains("dialog-open")).toBe(false);
  expect(document.activeElement).toBe(opener);
  opener.remove();
});
