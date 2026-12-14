import type { ComponentChildren } from "preact";
import type { Status } from "../../src/shared/constants";
import { formatHours } from "../lib/format";

interface Children {
  children?: ComponentChildren;
}

/** Page title with optional controls (search box, "New" button) on the right. */
export function PageBar({ title, children }: Children & { title: string }) {
  return (
    <div class="bar">
      <h1>{title}</h1>
      {children ? <div>{children}</div> : null}
    </div>
  );
}

export function Card({
  children,
  narrow = false,
  class: extra = "",
}: Children & { narrow?: boolean; class?: string }) {
  return <div class={`card ${narrow ? "narrow" : ""} ${extra}`.trim()}>{children}</div>;
}

/** A line in a list: details on the left, actions or a value on the right. */
export function Row({ children }: Children) {
  return <div class="row">{children}</div>;
}

export function Actions({ children, spaced = false }: Children & { spaced?: boolean }) {
  return (
    <span class="acts" style={spaced ? { marginTop: "10px" } : undefined}>
      {children}
    </span>
  );
}

export const Muted = ({ children }: Children) => <span class="mute">{children}</span>;

export const Tag = ({ children }: Children) => <span class="tag">{children}</span>;

const STATUS_LABELS: Record<Status, string> = {
  approved: "Approved",
  rejected: "Rejected",
  pending: "Pending",
};

export const StatusTag = ({ status }: { status: Status }) => (
  <span class={`tag st-${status}`}>{STATUS_LABELS[status]}</span>
);

/** The message shown inside a card or list when there is nothing to list yet. */
export const Empty = ({ children }: Children) => <p class="mute">{children}</p>;

export interface StatItem {
  value: string;
  label: string;
}

export function StatTiles({ items }: { items: StatItem[] }) {
  return (
    <div class="stats">
      {items.map((item) => (
        <div class="stat" key={item.label}>
          <b>{item.value}</b>
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export interface MeterRow {
  label: string;
  hours: number;
}

/** A list of labelled horizontal bars, scaled to the largest value. */
export function MeterRows({ rows }: { rows: MeterRow[] }) {
  if (rows.length === 0) return <Empty>No data yet.</Empty>;
  const max = Math.max(1, ...rows.map((r) => r.hours));
  return (
    <>
      {rows.map((row) => (
        <Row key={row.label}>
          <span style={{ flex: "0 0 150px" }}>{row.label}</span>
          <span style={{ flex: 1 }}>
            <div
              class="meter"
              style={{ width: `${String(Math.max(1, (row.hours / max) * 100))}%` }}
            />
          </span>
          <b>{formatHours(row.hours * 60)} h</b>
        </Row>
      ))}
    </>
  );
}

/** Wraps a wide table so it scrolls sideways on a phone instead of breaking the page. */
export const TableWrap = ({ children }: Children) => (
  <div class="tw">
    <table>{children}</table>
  </div>
);
