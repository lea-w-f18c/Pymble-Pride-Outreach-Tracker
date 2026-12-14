import { toast } from "../state/toast";

/** The message bar at the bottom of the screen; the stylesheet shows it when `show` is set. */
export function ToastHost() {
  const current = toast.value;
  return (
    <div id="toast" class={current ? `show${current.bad ? " bad" : ""}` : ""} role="status">
      {current?.text}
    </div>
  );
}
