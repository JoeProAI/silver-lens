import type { CatalogIdentification } from "./schema";

export type CatalogRecord = {
  id: string;
  capturedAt: string;
  mode: "demo" | "live";
  result: CatalogIdentification;
};

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

function cellValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

export function recordsToJson(records: CatalogRecord[]): string {
  return JSON.stringify(
    records.map((record) => ({
      id: record.id,
      capturedAt: record.capturedAt,
      mode: record.mode,
      ...record.result,
    })),
    null,
    2,
  );
}

export function recordsToCsv(records: CatalogRecord[]): string {
  const extraKeys = new Set<string>();
  for (const record of records) {
    for (const key of Object.keys(record.result)) {
      extraKeys.add(key);
    }
  }

  const headers = ["id", "capturedAt", "mode", ...Array.from(extraKeys)];
  const rows = records.map((record) =>
    headers.map((header) => {
      if (header === "id") return csvEscape(record.id);
      if (header === "capturedAt") return csvEscape(record.capturedAt);
      if (header === "mode") return csvEscape(record.mode);
      return csvEscape(cellValue(record.result[header]));
    }),
  );

  return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

export function downloadText(filename: string, contents: string, mime: string) {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
