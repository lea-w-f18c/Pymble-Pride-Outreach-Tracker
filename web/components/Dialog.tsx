import type { ComponentChildren } from "preact";
import { useEffect, useId, useRef } from "preact/hooks";

interface DialogProps {
  title: string;
  /** Called by the close button and the Escape key. Clicking outside the dialog does nothing. */
  onClose: () => void;
  children: ComponentChildren;
  /** Buttons for the fixed bottom bar, e.g. Save. Left out = no bar. */
  footer?: ComponentChildren;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal window with a fixed header and footer and a scrolling body. It closes only from its own
 * close button or the Escape key, so a stray tap on the page behind it cannot lose someone's work.
 * On a phone it fills the bottom of the screen; on a desktop it sits in the middle.
 */
export function Dialog({ title, onClose, children, footer }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    document.body.classList.add("dialog-open"); // stops the page behind from scrolling

    // Start on the first field in the body, else on the panel itself.
    const body = panel.current?.querySelector<HTMLElement>(".dialog-body");
    const first = body?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel.current)?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel.current) return;
      // Keep Tab inside the dialog.
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (!firstItem || !lastItem) return;
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("dialog-open");
      before?.focus(); // back to the button that opened it
    };
  }, []);

  return (
    // No click handler here on purpose: tapping outside must not close the dialog.
    <div class="dialog-backdrop">
      <div
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        ref={panel}
      >
        <header class="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            class="icon-btn"
            aria-label="Close"
            title="Close (Esc)"
            onClick={onClose}
          >
            &times;
          </button>
        </header>
        <div class="dialog-body">{children}</div>
        {footer ? <footer class="dialog-foot">{footer}</footer> : null}
      </div>
    </div>
  );
}
