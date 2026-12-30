import { normalize, type Employee, type Org } from "./ma-tracker";
import type { AnalysisMode } from "./simulation";

/**
 * Everything here runs in the browser. Files are read with the File API and
 * parsed in memory; nothing is uploaded. Errors carry friendly, data-free
 * messages only, so file contents can never end up in a log or error report.
 */
export class ImportError extends Error {}

export type Field =
  | "name"
  | "title"
  | "department"
  | "org"
  | "salary"
  | "responsibilities"
  | "team"
  | "subTeam"
  | "location"
  | "manager";

export const FIELDS: { key: Field; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "title", label: "Job title" },
  { key: "department", label: "Department" },
  { key: "org", label: "Organization" },
  { key: "salary", label: "Salary" },
  { key: "responsibilities", label: "Responsibilities" },
];

/** A department review has one organization, and adds team structure instead. */
const DEPARTMENT_FIELDS: { key: Field; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "title", label: "Job title" },
  { key: "department", label: "Department" },
  { key: "team", label: "Team" },
  { key: "subTeam", label: "Sub-team" },
  { key: "location", label: "Location" },
  { key: "manager", label: "Manager" },
  { key: "salary", label: "Salary" },
  { key: "responsibilities", label: "Responsibilities" },
];

export const fieldsFor = (mode: AnalysisMode) => (mode === "department" ? DEPARTMENT_FIELDS : FIELDS);

/** `notes` are data-free remarks about how the file was read (for example skipped hidden rows). */
export type Table = { headers: string[]; rows: string[][]; notes?: string[] };
export type Mapping = Record<Field, number>;

export const TEMPLATE_HEADERS = [
  "Name",
  "Job Title",
  "Department",
  "Organization",
  "Annual Salary",
  "Responsibilities",
];

export const DEPARTMENT_TEMPLATE_HEADERS = [
  "Name",
  "Job Title",
  "Department",
  "Team",
  "Sub-team",
  "Location",
  "Manager",
  "Annual Salary",
  "Responsibilities",
];

export const templateHeaders = (mode: AnalysisMode) =>
  mode === "department" ? DEPARTMENT_TEMPLATE_HEADERS : TEMPLATE_HEADERS;

export type PresetId =
  | "generic"
  | "bamboohr"
  | "gusto"
  | "rippling"
  | "workday"
  | "adp"
  | "hibob"
  | "deel";

/** Typical export column names per HR system. They only pre-fill the mapping. */
export const PRESETS: { id: PresetId; label: string; headers: Partial<Record<Field, string[]>> }[] = [
  { id: "generic", label: "Other / generic", headers: {} },
  {
    id: "bamboohr",
    label: "BambooHR",
    headers: {
      name: ["Employee Name", "Name"],
      title: ["Job Title"],
      department: ["Department", "Division"],
      salary: ["Pay Rate", "Annual Salary", "Compensation"],
      responsibilities: ["Job Description", "Responsibilities"],
    },
  },
  {
    id: "gusto",
    label: "Gusto",
    headers: {
      name: ["Employee", "Full Name", "Name"],
      title: ["Job Title", "Title"],
      department: ["Department"],
      salary: ["Annual Salary", "Compensation", "Rate"],
      org: ["Company"],
    },
  },
  {
    id: "rippling",
    label: "Rippling",
    headers: {
      name: ["Employee", "Full Name", "Name"],
      title: ["Title", "Job Title"],
      department: ["Department"],
      salary: ["Annual Compensation", "Compensation", "Annual Salary"],
      org: ["Entity", "Company"],
    },
  },
  {
    id: "workday",
    label: "Workday",
    headers: {
      name: ["Worker", "Employee", "Legal Name"],
      title: ["Business Title", "Job Profile", "Position"],
      department: ["Supervisory Organization", "Cost Center"],
      salary: ["Total Base Pay Annualized", "Total Base Pay", "Annual Salary"],
      org: ["Company"],
      responsibilities: ["Job Description Summary", "Job Description"],
    },
  },
  {
    id: "adp",
    label: "ADP",
    headers: {
      name: ["Employee Name", "Payroll Name", "Name"],
      title: ["Job Title Description", "Job Title"],
      department: ["Home Department Description", "Department"],
      salary: ["Annual Salary"],
      org: ["Business Unit Description", "Company Code"],
    },
  },
  {
    id: "hibob",
    label: "HiBob",
    headers: {
      name: ["Display name", "Full name"],
      title: ["Job title"],
      department: ["Department"],
      salary: ["Base salary", "Salary"],
      org: ["Company"],
    },
  },
  {
    id: "deel",
    label: "Deel",
    headers: {
      name: ["Worker Name", "Full Name", "Name"],
      title: ["Job Title"],
      department: ["Department", "Team"],
      salary: ["Gross Annual Salary", "Compensation", "Salary"],
      org: ["Legal Entity", "Entity"],
      responsibilities: ["Scope of Work", "Job Description"],
    },
  },
];

const GENERIC: Record<Field, string[]> = {
  name: [
    "Employee Name",
    "Full Name",
    "Name",
    "Worker",
    "Employee",
    "Legal Name",
    "Display Name",
    "Preferred Name",
    "Staff Name",
    "Worker Name",
    "Payroll Name",
  ],
  title: ["Job Title", "Title", "Position", "Role", "Business Title", "Job Profile", "Designation"],
  department: ["Department", "Dept", "Team", "Division", "Function", "Business Unit", "Cost Center"],
  org: [
    "Organization",
    "Organisation",
    "Org",
    "Company",
    "Entity",
    "Legal Entity",
    "Acquirer/Target",
    "Side",
    "Source Company",
  ],
  salary: [
    "Salary",
    "Annual Salary",
    "Base Pay",
    "Base Salary",
    "Compensation",
    "Annual Compensation",
    "Pay Rate",
    "Total Base Pay",
    "Annual Pay",
    "CTC",
    "Pay",
  ],
  responsibilities: [
    "Responsibilities",
    "Duties",
    "Job Description",
    "Key Tasks",
    "Key Responsibilities",
    "Job Duties",
    "Role Description",
    "Accountabilities",
    "Tasks",
    "Scope of Work",
    "Description",
  ],
  team: ["Team", "Team Name", "Work Team", "Crew"],
  subTeam: ["Sub-team", "Subteam", "Sub Team", "Sub-department", "Subdepartment", "Squad", "Pod", "Section", "Work Group"],
  location: ["Location", "Work Location", "Office", "Office Location", "Site", "Base Location", "City", "Country"],
  manager: ["Manager", "Manager Name", "Line Manager", "Reports To", "Reporting Manager", "Direct Manager", "Supervisor"],
};

const headerKey = (value: string) =>
  value
    .toLowerCase()
    .replace(/#/g, "number")
    .replace(/[^a-z0-9]/g, "");

const EXACT_ORDER: Field[] = ["name", "title", "department", "org", "salary", "responsibilities"];
const LOOSE_ORDER: Field[] = ["responsibilities", "salary", "department", "title", "org", "name"];
const DEPARTMENT_EXACT_ORDER: Field[] = ["name", "title", "department", "team", "subTeam", "location", "manager", "salary", "responsibilities"];
const DEPARTMENT_LOOSE_ORDER: Field[] = ["responsibilities", "salary", "subTeam", "team", "department", "manager", "location", "title", "name"];
const LOOSE_BLOCK: Partial<Record<Field, RegExp>> = {
  name: /manager|supervisor|reportsto|email|number|id$|code|date|type|status|department|company|team|file|first|last|middle|entity|site|location/,
  salary: /currency|frequency|type|date|effective|schedule|period|unit|basis|per$/,
  title: /manager|supervisor|reportsto/,
  team: /sub|lead|manager|size|count/,
  subTeam: /lead|manager|size|count/,
  location: /ethnic|capac|website|email|date|officer|code$|id$/,
  manager: /email|id$|number|level|date/,
};

const FIRST_NAME_KEYS = ["firstname", "givenname", "legalfirstname", "preferredfirstname", "forename", "first", "namefirst"];
const LAST_NAME_KEYS = ["lastname", "surname", "familyname", "legallastname", "last", "namelast"];
const FULL_NAME_KEYS = ["name", "fullname", "employeename", "displayname", "legalname", "workername", "payrollname", "staffname"];

/** Header words we recognize. Used to find the header row when a sheet has title rows above it. */
const KNOWN_HEADERS = new Set<string>(
  [
    ...Object.values(GENERIC).flat(),
    ...PRESETS.flatMap((preset) => Object.values(preset.headers).flat()),
    "Employee ID",
    "Employee #",
    "Email",
    "Work Email",
    "Location",
    "Hire Date",
    "Start Date",
    "Manager",
    "Currency",
    "Pay Type",
    "Employment Type",
    "Status",
    "Sub-team",
    "Subteam",
    "Team Name",
    "Office",
    "Work Location",
    "Line Manager",
    "Reports To",
  ]
    .map(headerKey)
    .concat(FIRST_NAME_KEYS, LAST_NAME_KEYS),
);

export function autoMap(headers: string[], presetId: PresetId, mode: AnalysisMode = "merger"): Mapping {
  const preset = PRESETS.find((p) => p.id === presetId);
  const keys = headers.map(headerKey);
  const mapping: Mapping = {
    name: -1,
    title: -1,
    department: -1,
    org: -1,
    salary: -1,
    responsibilities: -1,
    team: -1,
    subTeam: -1,
    location: -1,
    manager: -1,
  };
  const department = mode === "department";
  const used = new Set<number>();
  const candidates = (field: Field) =>
    [...(preset?.headers[field] ?? []), ...GENERIC[field]].map(headerKey);

  for (const field of department ? DEPARTMENT_EXACT_ORDER : EXACT_ORDER) {
    for (const candidate of candidates(field)) {
      const index = keys.findIndex((key, i) => key === candidate && !used.has(i));
      if (index >= 0) {
        mapping[field] = index;
        used.add(index);
        break;
      }
    }
  }
  for (const field of department ? DEPARTMENT_LOOSE_ORDER : LOOSE_ORDER) {
    if (mapping[field] >= 0) continue;
    // With a Sub-department column in a department review, "Department" must not grab it.
    const block = department && field === "department" ? /sub/ : LOOSE_BLOCK[field];
    for (const candidate of candidates(field)) {
      if (candidate.length < 4) continue;
      const index = keys.findIndex(
        (key, i) => !used.has(i) && key.includes(candidate) && !(block && block.test(key)),
      );
      if (index >= 0) {
        mapping[field] = index;
        used.add(index);
        break;
      }
    }
  }
  return mapping;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Turns raw rows into a clean table. Finds the header row (reports often have
 * title rows above it), drops empty rows, empty columns and a trailing total row.
 */
export function tableFromRows(raw: unknown[][], notes: string[] = []): Table {
  const all = raw.map((row) => row.map((cell) => (cell == null ? "" : String(cell).trim())));
  const filled = (row: string[]) => row.some((cell) => cell !== "");

  let headerAt = -1;
  let best = 1;
  for (let i = 0; i < Math.min(30, all.length); i++) {
    const score = (all[i] ?? []).filter((cell) => KNOWN_HEADERS.has(headerKey(cell))).length;
    if (score > best) {
      best = score;
      headerAt = i;
    }
  }
  if (headerAt < 0) headerAt = all.findIndex(filled);
  const first = all[headerAt];
  let rows = all.slice(headerAt + 1).filter(filled);
  if (!first || rows.length === 0) {
    throw new ImportError("We couldn't find a header row followed by at least one employee row.");
  }
  const above = all.slice(0, headerAt).filter(filled).length;
  if (above > 0) notes.push(`${plural(above, "title row")} above the column names ${above === 1 ? "was" : "were"} skipped.`);

  const isTotal = (row: string[]) => /^(grand\s+|sub)?totals?\b/i.test(row.find((cell) => cell !== "") ?? "");
  const totals = rows.filter(isTotal).length;
  if (totals > 0 && totals < rows.length) {
    rows = rows.filter((row) => !isTotal(row));
    notes.push(`${plural(totals, "total row")} ${totals === 1 ? "was" : "were"} left out.`);
  }

  const width = Math.max(first.length, ...rows.map((row) => row.length));
  const keep = Array.from({ length: width }, (_, i) => i).filter(
    (i) => (first[i] ?? "") !== "" || rows.some((row) => (row[i] ?? "") !== ""),
  );
  const headers = keep.map((i, position) => first[i] || `Column ${position + 1}`);
  const body = rows.map((row) => keep.map((i) => row[i] ?? ""));

  // "First name" + "Last name" exports: add a combined column so names map cleanly.
  const keys = headers.map(headerKey);
  const hasFull = keys.some((k) => FULL_NAME_KEYS.includes(k));
  const firstIdx = keys.findIndex((k) => FIRST_NAME_KEYS.includes(k));
  const lastIdx = keys.findIndex((k) => LAST_NAME_KEYS.includes(k));
  if (!hasFull && firstIdx >= 0 && lastIdx >= 0) {
    headers.push("Full Name");
    for (const row of body) row.push(`${row[firstIdx] ?? ""} ${row[lastIdx] ?? ""}`.trim());
  }
  return notes.length > 0 ? { headers, rows: body, notes } : { headers, rows: body };
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isRecordList = (value: unknown): value is Json[] =>
  Array.isArray(value) && value.length > 0 && value.every(isRecord);

const LIST_WORDS = /^(employees?|staff|people|persons?|workers?|members?|data|items|records|rows|results|list|team|roster|headcount)$/i;
const ORG_KEYS = ["organization", "organisation", "org", "company", "entity", "legalentity"];

export function tableFromJson(value: unknown): Table {
  // Find every list of records, remembering the keys above it ("acquirer" > "employees").
  const lists: { path: string[]; items: Json[] }[] = [];
  const walk = (node: unknown, path: string[], depth: number) => {
    if (isRecordList(node)) lists.push({ path, items: node });
    else if (isRecord(node) && depth < 5) {
      for (const [key, child] of Object.entries(node)) walk(child, [...path, key], depth + 1);
    }
  };
  walk(value, [], 0);
  if (lists.length === 0) throw new ImportError("The JSON file needs to contain a list of employees.");

  // A list of companies, each holding its own list of employees.
  const groups: { label: string; items: Json[] }[] = [];
  for (const list of lists) {
    const label = list.path.filter((key) => !LIST_WORDS.test(key)).join(" ");
    const nestedKey = Object.keys(list.items[0] ?? {}).find((key) => list.items.every((item) => isRecordList(item[key])));
    if (nestedKey) {
      for (const parent of list.items) {
        const own = Object.entries(parent).find(([key, v]) => typeof v === "string" && /name|company|label|org|entity/i.test(key));
        groups.push({ label: own ? String(own[1]) : label, items: parent[nestedKey] as Json[] });
      }
    } else groups.push({ label, items: list.items });
  }

  const cell = (v: unknown): string => {
    if (v == null) return "";
    if (Array.isArray(v)) {
      return v
        .map((x) => {
          if (!isRecord(x)) return String(x ?? "");
          const text = Object.entries(x).find(([, inner]) => typeof inner === "string");
          return text ? String(text[1]) : "";
        })
        .filter(Boolean)
        .join("\n");
    }
    return String(v);
  };
  const flatten = (record: Json, prefix: string, out: Map<string, string>) => {
    for (const [key, v] of Object.entries(record)) {
      const name = prefix ? `${prefix} ${key}` : key;
      if (isRecord(v)) flatten(v, name, out);
      else out.set(name, cell(v));
    }
    return out;
  };

  const labelled = groups.length > 1 && groups.every((g) => g.label !== "");
  const records: Map<string, string>[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      const flat = flatten(item, "", new Map());
      const hasOrg = Array.from(flat.keys()).some((key) => ORG_KEYS.includes(headerKey(key)));
      if (labelled && !hasOrg) flat.set("Organization", group.label);
      records.push(flat);
    }
  }
  const headers: string[] = [];
  for (const record of records) for (const key of record.keys()) if (!headers.includes(key)) headers.push(key);
  return tableFromRows([headers, ...records.map((record) => headers.map((h) => record.get(h) ?? ""))]);
}

/** Reads text as UTF-8, UTF-16 (Excel "Unicode text") or, failing that, Windows-1252. */
export function decodeText(buffer: ArrayBuffer, notes: string[] = []): string {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    notes.push(
      "This file isn't saved as UTF-8, so it was read as Western European (Windows-1252). Check that accented names look right.",
    );
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export async function parseText(text: string, options: { delimiter?: string; notes?: string[] } = {}): Promise<Table> {
  if (!text.trim()) throw new ImportError("There is nothing to import yet.");
  const Papa = (await import("papaparse")).default;
  let source = text.replace(/^\uFEFF/, "");
  let delimiter = options.delimiter;
  // Excel writes "sep=;" on the first line of some CSV exports.
  const hint = source.match(/^sep=(.)\r?\n/i);
  if (hint) {
    source = source.slice(hint[0].length);
    delimiter = delimiter ?? hint[1];
  }
  let data: unknown[][];
  try {
    const result = Papa.parse<string[]>(source, {
      skipEmptyLines: "greedy",
      delimitersToGuess: [",", "\t", ";", "|"],
      ...(delimiter ? { delimiter } : {}),
    });
    data = result.data;
  } catch {
    throw new ImportError("We couldn't read that as a table. Check it has one row per employee.");
  }
  return tableFromRows(data, options.notes ?? []);
}

/** Guesses the side of the deal from a file or sheet name. */
export function guessOrg(label: string): Org | null {
  const key = label.toLowerCase();
  if (/target|acquired|seller|acquiree/.test(key)) return "target";
  if (/acquir|buyer|parent/.test(key)) return "acquirer";
  return null;
}

/** `label` is the sheet name when a workbook has several sheets with employees. */
export type ParsedSheet = { label: string | null; table: Table; orgHint: Org | null };

export async function parseFile(file: File): Promise<ParsedSheet[]> {
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  const single = (table: Table): ParsedSheet[] => [{ label: null, table, orgHint: guessOrg(file.name) }];

  if (extension === "json") {
    let value: unknown;
    try {
      value = JSON.parse(decodeText(await file.arrayBuffer()).replace(/^\uFEFF/, ""));
    } catch {
      throw new ImportError("That JSON file isn't valid. Check it was exported correctly.");
    }
    return single(tableFromJson(value));
  }

  if (extension === "xlsx" || extension === "xls") {
    const sheets: { name: string; rows: unknown[][]; notes: string[] }[] = [];
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellStyles: true });
      workbook.SheetNames.forEach((name, index) => {
        const sheet = workbook.Sheets[name];
        const ref = sheet?.["!ref"];
        if (!sheet || !ref) return;
        if ((workbook.Workbook?.Sheets?.[index]?.Hidden ?? 0) > 0) return;
        const range = XLSX.utils.decode_range(ref);

        // Merged cells hold their value in the top cell only: repeat it down the rows.
        for (const merge of sheet["!merges"] ?? []) {
          const top = sheet[XLSX.utils.encode_cell(merge.s)] as unknown;
          if (!top) continue;
          for (let r = merge.s.r + 1; r <= merge.e.r; r++) {
            const address = XLSX.utils.encode_cell({ r, c: merge.s.c });
            if (!sheet[address]) sheet[address] = { ...(top as object) };
          }
        }

        const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          raw: false,
          defval: "",
          blankrows: true,
          range: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: range.e }),
        });
        const has = (v: unknown) => v != null && String(v).trim() !== "";
        const hiddenRows = new Set<number>();
        (sheet["!rows"] ?? []).forEach((info, r) => {
          if (info?.hidden && (grid[r] ?? []).some(has)) hiddenRows.add(r);
        });
        const hiddenCols = new Set<number>();
        (sheet["!cols"] ?? []).forEach((info, c) => {
          if (info?.hidden && grid.some((row) => has(row[c]))) hiddenCols.add(c);
        });
        const notes: string[] = [];
        if (hiddenRows.size > 0) {
          notes.push(`${plural(hiddenRows.size, "hidden row")} in the sheet ${hiddenRows.size === 1 ? "was" : "were"} skipped. Unhide rows in the file if they should be included.`);
        }
        if (hiddenCols.size > 0) {
          notes.push(`${plural(hiddenCols.size, "hidden column")} in the sheet ${hiddenCols.size === 1 ? "was" : "were"} skipped.`);
        }
        const rows = grid
          .filter((_, r) => !hiddenRows.has(r))
          .map((row) => row.filter((_, c) => !hiddenCols.has(c)));
        sheets.push({ name, rows, notes });
      });
    } catch {
      throw new ImportError("We couldn't open that Excel file. Try saving it again as .xlsx or .csv.");
    }

    const parsed: (ParsedSheet & { score: number })[] = [];
    for (const sheet of sheets) {
      try {
        const table = tableFromRows(sheet.rows, sheet.notes);
        const score = Object.values(autoMap(table.headers, "generic")).filter((i) => i >= 0).length;
        parsed.push({ label: sheet.name, table, orgHint: guessOrg(sheet.name) ?? guessOrg(file.name), score });
      } catch (error) {
        if (!(error instanceof ImportError)) throw error;
      }
    }
    if (parsed.length === 0) {
      throw new ImportError("We couldn't find a header row followed by at least one employee row.");
    }
    // Leave out sheets that don't look like employee lists (notes, summaries, lookups).
    const useful = parsed.some((p) => p.score >= 2) ? parsed.filter((p) => p.score >= 2) : parsed;
    return useful.map(({ label, table, orgHint }) => ({
      label: useful.length > 1 ? label : null,
      table,
      orgHint,
    }));
  }

  if (["csv", "tsv", "txt"].includes(extension)) {
    const notes: string[] = [];
    let text: string;
    try {
      text = decodeText(await file.arrayBuffer(), notes);
    } catch {
      throw new ImportError("We couldn't read that file.");
    }
    return single(await parseText(text, { notes, ...(extension === "tsv" ? { delimiter: "\t" } : {}) }));
  }
  throw new ImportError("Unsupported file type. Use CSV, TSV, TXT, XLSX, XLS or JSON.");
}

/**
 * Splits a responsibilities cell on commas, semicolons, new lines, bullets and
 * numbered lists. Paragraph-style job descriptions are split into sentences.
 */
export function splitResponsibilities(raw: string): string[] {
  const text = raw.replace(/\r/g, "").trim();
  if (!text) return [];
  const pieces = text
    .replace(/[•●▪◦‣∙·]/g, "\n")
    .replace(/(^|\s)\(?\d{1,2}[.)]\s+/g, "\n")
    .split(/\n|;/)
    .map((piece) => piece.replace(/^\s*[-–—*]+\s+/, "").trim())
    .filter(Boolean);

  const out: string[] = [];
  const seen = new Set<string>();
  for (const piece of pieces) {
    let parts: string[];
    if (/[.!?]\s+[A-Z]/.test(piece)) {
      parts = piece.replace(/([.!?])\s+(?=[A-Z(])/g, "$1\n").split("\n");
    } else {
      const byComma = piece.split(",");
      const average = piece.length / byComma.length;
      // Short comma-separated items are a list; long ones are one sentence.
      parts = byComma.length > 1 && average <= 45 ? byComma : [piece];
    }
    for (const part of parts) {
      const clean = part.trim().replace(/[.,;:]+$/, "").trim();
      const key = normalize(clean);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export type PayPeriod = "year" | "month" | "week" | "day" | "hour";
export type Pay = {
  value: number;
  status: "ok" | "cleaned" | "missing";
  /** Stated in the cell ("/hr", "per month"); null when the cell doesn't say. */
  period: PayPeriod | null;
  /** Currency code stated in the cell, if any. */
  currency: string | null;
};

const CURRENCY_CODE = /\b(usd|eur|gbp|inr|sgd|aed|cad|aud|chf|jpy|cny|sek|nok|dkk|pln|brl|mxn|zar|nzd|hkd)\b/;

export function currencyOf(text: string): string | null {
  const lower = text.toLowerCase();
  const code = lower.match(CURRENCY_CODE)?.[1];
  if (code) return code.toUpperCase();
  if (/s\$/.test(lower)) return "SGD";
  if (/c\$/.test(lower)) return "CAD";
  if (/a\$/.test(lower)) return "AUD";
  if (lower.includes("€")) return "EUR";
  if (lower.includes("£")) return "GBP";
  if (lower.includes("₹") || /\brs\.?(\s|\d|$)/.test(lower)) return "INR";
  if (lower.includes("¥")) return "JPY";
  if (lower.includes("$")) return "USD";
  return null;
}

const periodOf = (lower: string): PayPeriod | null => {
  const per = "(?:\\/\\s*|\\bper\\s*|\\ban?\\s+)";
  if (new RegExp(`${per}(?:hr|hour|h)\\b|hourly`).test(lower)) return "hour";
  if (new RegExp(`${per}(?:mo|mth|month)\\b|monthly`).test(lower)) return "month";
  if (new RegExp(`${per}(?:wk|week)\\b|weekly`).test(lower)) return "week";
  if (new RegExp(`${per}day\\b|daily`).test(lower)) return "day";
  if (new RegExp(`${per}(?:yr|year|annum)\\b|annual|yearly|p\\.a\\.`).test(lower)) return "year";
  return null;
};

/** "1.234,50", "1,234.50", "12,50,000", "85 000" and "85.000" all become plain numbers. */
function plainNumber(digits: string, decimalLikely: boolean): number {
  let text = digits.replace(/[\s'’\u00a0\u202f]/g, "");
  const dot = text.lastIndexOf(".");
  const comma = text.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) {
    text = dot > comma ? text.replace(/,/g, "") : text.replace(/\./g, "").replace(",", ".");
  } else if (comma >= 0) {
    text = /^\d+,\d{1,2}$/.test(text) ? text.replace(",", ".") : text.replace(/,/g, "");
  } else if (dot >= 0 && !decimalLikely && /^\d{1,3}(\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, "");
  }
  return Number(text);
}

const MULTIPLIERS: [RegExp, number][] = [
  [/^(k|thousand)\b/, 1_000],
  [/^(m|mn|mm|million)\b/, 1_000_000],
  [/^(lakhs?|lacs?|lpa)\b/, 100_000],
  [/^(cr|crores?)\b/, 10_000_000],
];

export function parsePay(raw: string): Pay {
  const text = raw.trim();
  const lower = text.toLowerCase();
  const period = periodOf(lower);
  const currency = currencyOf(text);
  const missing: Pay = { value: 0, status: "missing", period, currency };
  const match = lower.match(/\d[\d.,'’\s\u00a0\u202f]*/);
  if (!match) return missing;
  const digits = match[0].replace(/[.,'’\s\u00a0\u202f]+$/, "");
  const rest = lower.slice((match.index ?? 0) + digits.length).trimStart();
  const multiplier = MULTIPLIERS.find(([pattern]) => pattern.test(rest))?.[1] ?? 1;
  const number = plainNumber(digits, multiplier > 1 || (period !== null && period !== "year"));
  const value = Math.round(number * multiplier * 100) / 100;
  if (!Number.isFinite(value)) return missing;
  return {
    value: period === null || period === "year" ? Math.round(value) : value,
    status: /^\d+(\.\d+)?$/.test(text) ? "ok" : "cleaned",
    period,
    currency,
  };
}

export function parseSalary(raw: string): { value: number; status: "ok" | "cleaned" | "missing" } {
  const { value, status } = parsePay(raw);
  return { value, status };
}

export type ImportSource = { table: Table; mapping: Mapping; fileOrg: Org };

export type ImportIssues = {
  missingSalary: number;
  cleanedSalary: number;
  /** Hourly, daily, weekly or monthly pay: never converted to a yearly figure. */
  nonAnnual: number;
  lowSalary: number;
  duplicates: number;
  noResponsibilities: number;
  /** Currency codes found in salaries, when there is more than one. */
  currencies: string[];
  departmentsCombined: number;
  /** Team, sub-team and location names combined the same way. */
  labelsCombined: number;
  notes: string[];
  orgNote: string | null;
};

const roleId = (label: string) => {
  const word = label.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/)[0] ?? "";
  if (!word) return "Role";
  return (word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).slice(0, 14);
};

const ORG_WORDS = /target|acquired|seller|acquiree|acquir|buyer|parent/;

/**
 * True when the organization column should decide each row's side. A column with
 * one company name for the whole file can't tell the two sides apart, so the
 * per-file choice is used instead.
 */
export function usesOrgColumn(table: Table, mapping: Mapping): boolean {
  if (mapping.org < 0) return false;
  const values = new Set<string>();
  for (const row of table.rows) {
    const value = (row[mapping.org] ?? "").trim().toLowerCase();
    if (!value) continue;
    if (ORG_WORDS.test(value)) return true;
    values.add(value);
    if (values.size > 1) return true;
  }
  return false;
}

const PERIOD_HEADER = /(pay|rate|comp|salary|wage).*(type|per|unit|basis|period|frequency)|^per$|^unit$/;
const ID_HEADER = /^(employeeid|employeenumber|empid|empnumber|workerid|personnumber|associateid|staffid|id)$/;
const PERIOD_LABEL: Record<Exclude<PayPeriod, "year">, string> = {
  hour: "Hourly",
  day: "Daily",
  week: "Weekly",
  month: "Monthly",
};
const collapse = (value: string) => value.trim().replace(/\s+/g, " ");

export function buildAll(
  sources: ImportSource[],
  options: { anonymize: boolean; startIndex: number; makeId?: () => string; mode?: AnalysisMode },
): { employees: Employee[]; issues: ImportIssues } {
  const departmentMode = options.mode === "department";
  const makeId = options.makeId ?? (() => crypto.randomUUID());
  const issues: ImportIssues = {
    missingSalary: 0,
    cleanedSalary: 0,
    nonAnnual: 0,
    lowSalary: 0,
    duplicates: 0,
    noResponsibilities: 0,
    currencies: [],
    departmentsCombined: 0,
    labelsCombined: 0,
    notes: [],
    orgNote: null,
  };
  const employees: Employee[] = [];
  const rowCurrency: (string | null)[] = [];
  const seenRows = new Set<string>();
  const seenPeople = new Set<string>();
  const seenIds = new Set<string>();
  const roleCounters = new Map<string, number>();
  let unnamed = options.startIndex;
  let firstUnknownOrg: string | null = null;
  let firstUnknownLabel = "";

  const orgFrom = (value: string, fallback: Org): Org => {
    const key = value.trim().toLowerCase();
    if (!key) return fallback;
    if (/target|acquired|seller|acquiree/.test(key)) return "target";
    if (/acquir|buyer|parent/.test(key)) return "acquirer";
    if (firstUnknownOrg === null) {
      firstUnknownOrg = key;
      firstUnknownLabel = value.trim();
    }
    return key === firstUnknownOrg ? "acquirer" : "target";
  };

  // "finance", "FINANCE" and "Finance" are one department: use the most common spelling.
  const LABEL_FIELDS = ["department", "team", "subTeam", "location"] as const;
  const labels = new Map<string, Map<string, string>>();
  for (const field of LABEL_FIELDS) {
    const variantsByKey = new Map<string, Map<string, number>>();
    for (const { table, mapping } of sources) {
      const column = mapping[field];
      if (column < 0) continue;
      for (const row of table.rows) {
        const label = collapse(row[column] ?? "");
        if (!label) continue;
        const variants = variantsByKey.get(label.toLowerCase()) ?? new Map<string, number>();
        variants.set(label, (variants.get(label) ?? 0) + 1);
        variantsByKey.set(label.toLowerCase(), variants);
      }
    }
    const chosen = new Map<string, string>();
    for (const [key, variants] of variantsByKey) {
      const ranked = Array.from(variants.entries()).sort(
        (a, b) => b[1] - a[1] || Number(a[0] === key) - Number(b[0] === key),
      );
      chosen.set(key, ranked[0]?.[0] ?? key);
      if (variants.size > 1) {
        if (field === "department") issues.departmentsCombined++;
        else issues.labelsCombined++;
      }
    }
    labels.set(field, chosen);
  }
  const labelOf = (field: (typeof LABEL_FIELDS)[number], raw: string) => {
    const clean = collapse(raw);
    return labels.get(field)?.get(clean.toLowerCase()) ?? clean;
  };

  for (const source of sources) {
    const { mapping, table } = source;
    for (const note of table.notes ?? []) if (!issues.notes.includes(note)) issues.notes.push(note);
    const mapped = new Set(Object.values(mapping));
    const keys = table.headers.map(headerKey);
    const extra = (pattern: RegExp) => keys.findIndex((key, i) => !mapped.has(i) && pattern.test(key));
    const periodCol = extra(PERIOD_HEADER);
    const currencyCol = extra(/currency|ccy/);
    const idCol = extra(ID_HEADER);
    const salaryHeader = mapping.salary >= 0 ? (keys[mapping.salary] ?? "") : "";
    const headerPeriod: PayPeriod | null = /hourly|perhour/.test(salaryHeader)
      ? "hour"
      : /monthly|permonth/.test(salaryHeader)
        ? "month"
        : null;
    const orgColumn = !departmentMode && usesOrgColumn(table, mapping);

    for (const row of table.rows) {
      const get = (field: Field) => (mapping[field] >= 0 ? (row[mapping[field]] ?? "").trim() : "");
      const at = (index: number) => (index >= 0 ? (row[index] ?? "").trim() : "");
      const title = get("title");
      const department = labelOf("department", get("department"));
      const team = departmentMode ? labelOf("team", get("team")) : "";
      const subTeam = departmentMode ? labelOf("subTeam", get("subTeam")) : "";
      const location = departmentMode ? labelOf("location", get("location")) : "";
      const manager = departmentMode ? collapse(get("manager")) : "";
      const rawName = collapse(get("name"));
      const responsibilities = splitResponsibilities(get("responsibilities"));
      const pay = parsePay(get("salary"));
      // A department review has one organization, so every row sits on the same side.
      const org: Org = departmentMode ? "acquirer" : orgColumn ? orgFrom(get("org"), source.fileOrg) : source.fileOrg;
      const period: PayPeriod | null =
        pay.period ?? (/hour/i.test(at(periodCol)) ? "hour" : null) ?? headerPeriod;
      const currency = pay.status === "missing" ? null : (pay.currency ?? currencyOf(at(currencyCol)));
      let salary = pay.value;

      const flags: string[] = [];
      if (pay.status === "missing") {
        issues.missingSalary++;
        flags.push("No salary: counted as 0");
      } else if (period !== null && period !== "year") {
        issues.nonAnnual++;
        flags.push(
          `${PERIOD_LABEL[period]} pay (${pay.value} per ${period}): not converted to a yearly salary, counted as 0`,
        );
        salary = 0;
      } else {
        salary = Math.round(salary);
        if (pay.status === "cleaned") issues.cleanedSalary++;
        if (salary > 0 && salary < 1000) {
          issues.lowSalary++;
          flags.push("Salary looks low for a year: check it isn't hourly or monthly pay");
        }
      }
      if (responsibilities.length === 0) {
        issues.noResponsibilities++;
        flags.push("No responsibilities");
      }

      const rowKey = [rawName, title, department, org, salary, responsibilities.join("|")]
        .join("¦")
        .toLowerCase();
      const personKey = rawName ? [rawName, title, org].join("¦").toLowerCase() : "";
      const idKey = at(idCol).toLowerCase();
      if (seenRows.has(rowKey)) flags.push("Possible duplicate row");
      else if (idKey && seenIds.has(idKey)) flags.push("Possible duplicate: same employee ID as another row");
      else if (personKey && seenPeople.has(personKey)) {
        flags.push("Possible duplicate: same name and job title as another row");
      }
      if (flags.some((flag) => flag.startsWith("Possible duplicate"))) issues.duplicates++;
      seenRows.add(rowKey);
      if (personKey) seenPeople.add(personKey);
      if (idKey) seenIds.add(idKey);

      let name: string;
      if (options.anonymize) {
        const prefix = roleId(team || department || title);
        const count = (roleCounters.get(prefix) ?? 0) + 1;
        roleCounters.set(prefix, count);
        name = `${prefix}-${String(count).padStart(2, "0")}`;
      } else if (rawName) {
        name = rawName;
      } else {
        unnamed++;
        name = `Employee ${unnamed}`;
      }

      rowCurrency.push(currency);
      employees.push({
        id: makeId(),
        name,
        title: title || "Unspecified role",
        department: department || "Unassigned",
        org,
        salary,
        responsibilities,
        ...(team ? { team } : {}),
        ...(subTeam ? { subTeam } : {}),
        ...(location ? { location } : {}),
        ...(manager ? { manager } : {}),
        ...(flags.length > 0 ? { flags } : {}),
      });
    }
  }

  // Amounts are never converted, so more than one currency makes the totals unreliable.
  const counts = new Map<string, number>();
  for (const currency of rowCurrency) if (currency) counts.set(currency, (counts.get(currency) ?? 0) + 1);
  if (counts.size > 1) {
    const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const main = ranked[0]?.[0];
    issues.currencies = ranked.map(([code]) => code);
    employees.forEach((employee, index) => {
      const currency = rowCurrency[index];
      if (currency && currency !== main) {
        employee.flags = [...(employee.flags ?? []), `Salary is in ${currency}: not converted`];
      }
    });
  }

  if (firstUnknownOrg !== null) {
    issues.orgNote = `The organization column doesn't say "Acquirer" or "Target", so "${firstUnknownLabel}" was treated as the Acquirer and every other value as the Target. To change this, set that column to "Not in file" and choose the organization per file.`;
  }
  return { employees, issues };
}

export function issueMessages(issues: ImportIssues): string[] {
  const rows = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;
  const messages: string[] = [];
  if (issues.missingSalary > 0) {
    messages.push(
      `${rows(issues.missingSalary)} had no salary. It is treated as 0 and flagged in the roster.`,
    );
  }
  if (issues.nonAnnual > 0) {
    messages.push(
      `${rows(issues.nonAnnual)} had hourly, daily, weekly or monthly pay. It is not converted to a yearly salary: these rows count as 0 and are flagged in the roster.`,
    );
  }
  if (issues.currencies.length > 1) {
    messages.push(
      `Salaries are in more than one currency (${issues.currencies.join(", ")}). Amounts are not converted, so payroll and cost totals mix currencies. Convert them to one currency in your file for reliable totals.`,
    );
  }
  if (issues.lowSalary > 0) {
    messages.push(
      `${rows(issues.lowSalary)} had a salary under 1,000. Check that it isn't hourly or monthly pay.`,
    );
  }
  if (issues.cleanedSalary > 0) {
    messages.push(
      `${rows(issues.cleanedSalary)} had currency symbols, commas or text in the salary. They were cleaned to plain numbers.`,
    );
  }
  if (issues.duplicates > 0) {
    messages.push(
      `${rows(issues.duplicates)} may be ${issues.duplicates === 1 ? "a duplicate" : "duplicates"}. Nothing was removed: ${issues.duplicates === 1 ? "it is" : "they are"} imported and flagged so you can check.`,
    );
  }
  if (issues.noResponsibilities > 0) {
    messages.push(
      `${rows(issues.noResponsibilities)} have no responsibilities, so they can't be checked for overlaps.`,
    );
  }
  if (issues.departmentsCombined > 0) {
    messages.push(
      `${issues.departmentsCombined} department ${issues.departmentsCombined === 1 ? "name was" : "names were"} written with different capital letters or spacing. Each was combined into one department.`,
    );
  }
  if (issues.labelsCombined > 0) {
    messages.push(
      `${issues.labelsCombined} team, sub-team or location ${issues.labelsCombined === 1 ? "name was" : "names were"} written with different capital letters or spacing. Each was combined into one.`,
    );
  }
  messages.push(...issues.notes);
  if (issues.orgNote) messages.push(issues.orgNote);
  return messages;
}

export const employeesToRows = (employees: Employee[], mode: AnalysisMode = "merger"): string[][] =>
  mode === "department"
    ? employees.map((e) => [
        e.name,
        e.title,
        e.department,
        e.team ?? "",
        e.subTeam ?? "",
        e.location ?? "",
        e.manager ?? "",
        String(e.salary),
        e.responsibilities.join("; "),
      ])
    : employees.map((e) => [
    e.name,
    e.title,
    e.department,
    e.org === "acquirer" ? "Acquirer" : "Target",
        String(e.salary),
        e.responsibilities.join("; "),
      ]);
