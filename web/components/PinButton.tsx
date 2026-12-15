interface Props {
  pinned: boolean;
  /** What is being pinned, for screen readers. */
  name: string;
  disabled?: boolean;
  onToggle: () => void;
}

/** A star that pins something to the top of the Projects page. */
export const PinButton = ({ pinned, name, disabled = false, onToggle }: Props) => (
  <button
    class={`pin ${pinned ? "on" : ""}`}
    aria-pressed={pinned}
    aria-label={`Pin ${name}`}
    title={pinned ? "Unpin" : "Pin to the top"}
    disabled={disabled}
    onClick={onToggle}
  >
    {pinned ? "\u2605" : "\u2606"}
  </button>
);
