// The before-and-after report a paid plan exports: one row per field per photo,
// built from the same changes the result cards show. Nothing here fetches or
// uploads anything — the CSV and JSON are written from the results the browser
// already holds, so a report is never a claim about a file nobody read.

import { FIELD_BY_KEY } from "./fields";

/** The part of a loaded photo a report needs; the editor's Doc fits it. */
export type ReportDoc = {
  name: string;
  values: Record<string, string>;
  draft: Record<string, string>;
  removed: string[];
  status: string;
  savedName?: string;
  facts: {
    format: string;
    mime: string;
    width: number;
    height: number;
    writable: boolean;
  };
};

export type ReportRow = {
  file: string;
  field: string;
  tag: string;
  action: "cleared" | "changed" | "added";
  before: string;
  after: string;
};

export type ReportFile = {
  file: string;
  saved_as: string;
  format: string;
  mime: string;
  width: number;
  height: number;
  writable: boolean;
  status: string;
  changes: { field: string; tag: string; action: ReportRow["action"]; before: string; after: string }[];
};

function label(key: string): string {
  return FIELD_BY_KEY[key]?.label ?? key;
}

function tag(key: string): string {
  return FIELD_BY_KEY[key]?.tag ?? "";
}

/** Every change in one loaded photo, in field order then additions order. */
export function docRows(doc: ReportDoc): ReportRow[] {
  const rows: ReportRow[] = [];
  const keys = new Set<string>([...Object.keys(doc.values), ...Object.keys(doc.draft), ...doc.removed]);
  for (const key of keys) {
    const before = doc.values[key] ?? "";
    if (doc.removed.includes(key)) {
      rows.push({ file: doc.name, field: label(key), tag: tag(key), action: "cleared", before, after: "" });
      continue;
    }
    const after = doc.draft[key] ?? "";
    if (after === before) continue;
    rows.push({
      file: doc.name,
      field: label(key),
      tag: tag(key),
      action: before ? "changed" : "added",
      before,
      after,
    });
  }
  return rows;
}

export function reportRows(docs: ReportDoc[]): ReportRow[] {
  return docs.flatMap((doc) => docRows(doc));
}

function csvCell(value: string): string {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The CSV a Pro or Studio plan downloads: one row per changed field. */
export function reportCsv(docs: ReportDoc[], generatedAt = new Date()): string {
  const head = ["file", "field", "tag", "action", "before", "after"];
  const lines = [head.join(",")];
  for (const row of reportRows(docs)) {
    lines.push([row.file, row.field, row.tag, row.action, row.before, row.after].map(csvCell).join(","));
  }
  lines.push("");
  lines.push(["", "", "generated", csvCell(generatedAt.toISOString()), "", ""].join(","));
  return lines.join("\r\n");
}

export function reportFiles(docs: ReportDoc[]): ReportFile[] {
  return docs.map((doc) => ({
    file: doc.name,
    saved_as: doc.savedName ?? "",
    format: doc.facts.format,
    mime: doc.facts.mime,
    width: doc.facts.width,
    height: doc.facts.height,
    writable: doc.facts.writable,
    status: doc.status,
    changes: docRows(doc).map((row) => ({
      field: row.field,
      tag: row.tag,
      action: row.action,
      before: row.before,
      after: row.after,
    })),
  }));
}

/** The JSON a Studio plan downloads: the CSV's rows, grouped per photo. */
export function reportJson(docs: ReportDoc[], generatedAt = new Date()): string {
  const files = reportFiles(docs);
  return JSON.stringify(
    {
      report: "metadata before and after",
      generated_at: generatedAt.toISOString(),
      photos: files.length,
      changes: files.reduce((n, file) => n + file.changes.length, 0),
      files,
    },
    null,
    2,
  );
}

/** "photo.JPG" -> "photo-report.csv"; the batch's first name stands for the run. */
export function reportFileName(docs: ReportDoc[], extension: "csv" | "json"): string {
  const first = docs[0]?.name ?? "photo";
  const base = first.replace(/\.[^.]+$/, "") || "photo";
  const more = docs.length > 1 ? `-and-${docs.length - 1}-more` : "";
  return `${base}${more}-metadata-report.${extension}`;
}
