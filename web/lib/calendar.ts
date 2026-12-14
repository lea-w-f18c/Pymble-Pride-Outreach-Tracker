import { isoDate } from "./format";

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export interface MonthGrid {
  /** Empty cells before the 1st so it lands under the right weekday (Sunday-first). */
  leadingBlanks: number;
  /** ISO date of every day in the month. */
  days: string[];
}

/** `month` is 0-based, like Date. */
export function buildMonth(year: number, month: number): MonthGrid {
  const leadingBlanks = new Date(year, month, 1).getDay();
  const length = new Date(year, month + 1, 0).getDate();
  return {
    leadingBlanks,
    days: Array.from({ length }, (_, i) => isoDate(year, month, i + 1)),
  };
}

/** Moves a year/month pair by whole months, rolling the year over. */
export function shiftMonth(
  year: number,
  month: number,
  by: number,
): { year: number; month: number } {
  const index = year * 12 + month + by;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}
