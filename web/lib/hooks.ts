import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { errorMessage } from "./format";
import { flash } from "../state/toast";

/**
 * Runs a button's work with a busy flag (so it cannot be double-clicked) and shows any error as a
 * toast. Pass `success` to also confirm in a toast when it worked. Resolves to whether it worked.
 */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (work: () => Promise<void>, success?: string): Promise<boolean> => {
    setBusy(true);
    try {
      await work();
      if (success) flash(success);
      return true;
    } catch (error) {
      flash(errorMessage(error), true);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { run, busy };
}

export type Loaded<T> =
  { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

/** Loads data when the screen opens. `reload` fetches it again, e.g. after a change. */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<Loaded<T>>({ status: "loading" });
  const latest = useRef(load);
  latest.current = load;

  const reload = useCallback(async () => {
    try {
      setState({ status: "ready", data: await latest.current() });
    } catch (error) {
      const message = errorMessage(error);
      flash(message, true);
      setState({ status: "error", message });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, reload };
}
