const asText = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean") {
    return String(value);
  }
  return "";
};

/**
 * Cells starting with = + - @ (or a tab/return) can run as formulas when the file is opened in
 * Excel or Sheets, so they are prefixed with an apostrophe.
 */
function cell(value: unknown): string {
  let text = asText(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: Record<string, unknown>[]): string {
  const first = rows[0];
  if (!first) return "";
  const columns = Object.keys(first);
  const lines = rows.map((row) => columns.map((c) => cell(row[c])).join(","));
  return [columns.join(","), ...lines].join("\n");
}
