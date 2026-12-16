export type PartyGeoEntityKind = "country" | "state" | "district" | "city";

export const MAX_GEO_BULK_FILE_BYTES = 5 * 1024 * 1024; // 5MB

export type GeoBulkTemplateSpec = {
  filename: string;
  headers: string[];
  sampleRows: string[][];
};

export const GEO_BULK_TEMPLATES: Record<PartyGeoEntityKind, GeoBulkTemplateSpec> = {
  country: {
    filename: "medica_party_countries_template.csv",
    headers: ["name", "iso_code", "description", "is_active"],
    sampleRows: [
      ["India", "IN", "Republic of India", "true"],
      ["Nepal", "NP", "Federal Democratic Republic of Nepal", "true"],
      ["Bangladesh", "BD", "People's Republic of Bangladesh", "true"],
    ],
  },
  state: {
    filename: "medica_party_states_template.csv",
    headers: ["name", "country", "description", "is_active"],
    sampleRows: [
      ["Maharashtra", "India", "Western state", "true"],
      ["Karnataka", "India", "Southern state", "true"],
      ["Bagmati Province", "Nepal", "", "true"],
    ],
  },
  district: {
    filename: "medica_party_districts_template.csv",
    headers: ["name", "state", "country", "code", "description", "is_active"],
    sampleRows: [
      ["Pune", "Maharashtra", "India", "PNQ", "", "true"],
      ["Nagpur", "Maharashtra", "India", "NGP", "", "true"],
      ["Bengaluru Urban", "Karnataka", "India", "BLR", "", "true"],
    ],
  },
  city: {
    filename: "medica_party_cities_template.csv",
    headers: ["name", "state", "district", "country", "locality_type", "description", "is_active"],
    sampleRows: [
      ["Pune", "Maharashtra", "Pune", "India", "city", "", "true"],
      ["Baramati", "Maharashtra", "Pune", "India", "town", "", "true"],
      ["Nagpur", "Maharashtra", "Nagpur", "India", "city", "", "true"],
    ],
  },
};

function escapeCsvCell(value: unknown): string {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvString(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];
  return lines.join("\n");
}

export function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadGeoTemplateCsv(entity: PartyGeoEntityKind): void {
  const spec = GEO_BULK_TEMPLATES[entity];
  const csv = buildCsvString(spec.headers, spec.sampleRows);
  triggerCsvDownload(csv, spec.filename);
}

export function downloadGeoBulkIssuesCsv(
  entity: PartyGeoEntityKind,
  issues: Array<{ type: "skipped" | "failed"; rowNumber: number; name: string; reason: string }>,
): void {
  const headers = ["status", "row_number", "name", "reason"];
  const rows = issues.map((i) => [i.type, i.rowNumber, i.name, i.reason]);
  triggerCsvDownload(buildCsvString(headers, rows), `party_${entity}_bulk_issues.csv`);
}

/**
 * RFC-4180 CSV parser supporting quoted fields, escaped quotes (""), embedded commas,
 * embedded newlines inside quotes, UTF-8 BOM, and CRLF/LF line endings.
 */
export function parseCsvToRecords(rawText: string): Record<string, string>[] {
  const text = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell !== "")) {
    rows.push(currentRow);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (!header) return;
      obj[header] = (cells[idx] ?? "").trim();
    });
    records.push(obj);
  }

  return records;
}

export function parseGeoImportFileText(
  filename: string,
  text: string,
): Record<string, unknown>[] {
  if (filename.toLowerCase().endsWith(".json")) {
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : null;
    if (!arr) {
      throw new Error("JSON file must contain an array of objects.");
    }
    return arr.map((item) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : {},
    );
  }

  return parseCsvToRecords(text);
}

export function pickImportField(raw: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const direct = raw[key];
    if (direct != null && String(direct).trim() !== "") return String(direct).trim();
    const lower = raw[key.toLowerCase()];
    if (lower != null && String(lower).trim() !== "") return String(lower).trim();
  }
  return "";
}

export function parseImportBoolean(value: unknown, defaultValue = true): boolean {
  if (value === undefined || value === null || value === "") return defaultValue;
  if (typeof value === "boolean") return value;
  const s = String(value).trim().toLowerCase();
  if (["false", "0", "no", "n", "inactive", "disabled"].includes(s)) return false;
  if (["true", "1", "yes", "y", "active", "enabled"].includes(s)) return true;
  return defaultValue;
}
