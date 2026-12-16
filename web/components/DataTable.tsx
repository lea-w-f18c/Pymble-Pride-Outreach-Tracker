import type { ComponentChildren } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { Icon, type IconName } from "./Icon";

type SortValue = string | number | null | undefined;

export interface Column<T> {
  id: string;
  header: string;
  cell: (row: T) => ComponentChildren;
  /** Makes the column sortable by this value. */
  sortBy?: (row: T) => SortValue;
  /**
   * 1 = always shown. Higher numbers are dropped first when the table runs out of room. A dropped
   * column's value moves under the first column, so nothing is lost on a phone.
   */
  priority?: number;
  /** Room the column needs, in pixels (default 110). */
  minWidth?: number;
}

export interface RowAction<T> {
  label: (row: T) => string;
  icon: IconName;
  onClick: (row: T) => void;
  /** Return false to hide the button for a row. */
  show?: (row: T) => boolean;
  /** "danger" colours the icon for destructive actions. */
  tone?: "danger";
  disabled?: boolean;
}

export interface SortState {
  column: string;
  dir: "asc" | "desc";
}

interface DataTableProps<T> {
  rows: readonly T[];
  columns: readonly Column<T>[];
  rowKey: (row: T) => string | number;
  actions?: readonly RowAction<T>[];
  initialSort?: SortState;
  empty?: ComponentChildren;
  /** Names the table for screen readers. */
  label: string;
}

/** Room for one icon button, and the padding around the column. */
const ACTION_BUTTON = 44;
const ACTIONS_PADDING = 24;

/** Empty values go last in either direction; numbers compare as numbers, text ignores case. */
export function compareValues(a: SortValue, b: SortValue): number {
  const missingA = a === null || a === undefined || a === "";
  const missingB = b === null || b === undefined || b === "";
  if (missingA || missingB) return Number(missingA) - Number(missingB);
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function sortRows<T>(
  rows: readonly T[],
  column: Column<T> | undefined,
  dir: "asc" | "desc",
): T[] {
  const by = column?.sortBy;
  if (!by) return [...rows];
  const sign = dir === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: by(row) }))
    .sort((x, y) => {
      const missingX = x.value === null || x.value === undefined || x.value === "";
      const missingY = y.value === null || y.value === undefined || y.value === "";
      // Blanks stay at the bottom whichever way it is sorted.
      const order =
        missingX || missingY
          ? compareValues(x.value, y.value)
          : sign * compareValues(x.value, y.value);
      return order || x.index - y.index; // ties keep their original order
    })
    .map((entry) => entry.row);
}

/** Which columns fit in `width` pixels: the most important first, then as many others as will go. */
export function visibleColumnIds<T>(
  columns: readonly Column<T>[],
  width: number,
  actionCount: number,
): Set<string> {
  if (width <= 0) return new Set(columns.map((c) => c.id)); // not measured yet (or no layout)
  const byImportance = columns
    .map((column, index) => ({ column, index }))
    .sort((a, b) => (a.column.priority ?? 1) - (b.column.priority ?? 1) || a.index - b.index);
  let room = width - (actionCount > 0 ? actionCount * ACTION_BUTTON + ACTIONS_PADDING : 0);
  const shown = new Set<string>();
  for (const { column } of byImportance) {
    const need = column.minWidth ?? 110;
    const mustShow = (column.priority ?? 1) <= 1;
    if (mustShow || room >= need) {
      shown.add(column.id);
      room -= need;
    }
  }
  return shown;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  actions = [],
  initialSort,
  empty,
  label,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState | undefined>(initialSort);
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  // Re-checks which columns fit whenever the room changes (a window resize, a menu opening).
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    setWidth(element.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(() => {
      setWidth(element.clientWidth);
    });
    watcher.observe(element);
    return () => {
      watcher.disconnect();
    };
  }, []);

  const shown = useMemo(
    () => visibleColumnIds(columns, width, actions.length),
    [columns, width, actions.length],
  );
  const visible = columns.filter((c) => shown.has(c.id));
  const hidden = columns.filter((c) => !shown.has(c.id));

  const sorted = useMemo(
    () =>
      sortRows(
        rows,
        columns.find((c) => c.id === sort?.column),
        sort?.dir ?? "asc",
      ),
    [rows, columns, sort],
  );

  const toggleSort = (id: string) => {
    setSort((current) =>
      current?.column === id
        ? { column: id, dir: current.dir === "asc" ? "desc" : "asc" }
        : { column: id, dir: "asc" },
    );
  };

  if (rows.length === 0) return <p class="mute">{empty ?? "Nothing to show yet."}</p>;

  return (
    <div class="dt" ref={box}>
      <table aria-label={label}>
        <thead>
          <tr>
            {visible.map((column) => {
              const active = sort?.column === column.id;
              return (
                <th
                  key={column.id}
                  scope="col"
                  aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                >
                  {column.sortBy ? (
                    <button
                      type="button"
                      class="th-sort"
                      onClick={() => {
                        toggleSort(column.id);
                      }}
                    >
                      {column.header}
                      <span class="th-arrow" aria-hidden="true">
                        {active ? (sort.dir === "asc" ? "▲" : "▼") : "⇅"}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
            {actions.length > 0 ? (
              <th scope="col" class="dt-actions">
                <span class="sr">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)}>
              {visible.map((column, index) => (
                <td key={column.id}>
                  {column.cell(row)}
                  {index === 0 && hidden.length > 0 ? (
                    <div class="dt-more">
                      {hidden.map((h) => (
                        <div key={h.id}>
                          <span class="mute">{h.header}: </span>
                          {h.cell(row)}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </td>
              ))}
              {actions.length > 0 ? (
                <td class="dt-actions">
                  {actions
                    .filter((action) => action.show?.(row) ?? true)
                    .map((action, index) => (
                      <button
                        key={index}
                        type="button"
                        class={action.tone === "danger" ? "icon-btn danger" : "icon-btn"}
                        disabled={action.disabled}
                        title={action.label(row)}
                        aria-label={action.label(row)}
                        onClick={() => {
                          action.onClick(row);
                        }}
                      >
                        <Icon name={action.icon} />
                      </button>
                    ))}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
