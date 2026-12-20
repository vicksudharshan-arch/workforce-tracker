import { normalize, type Employee, type Org } from "./ma-tracker";

/**
 * Everything here runs in the browser. Files are read with the File API and
 * parsed in memory; nothing is uploaded. Errors carry friendly, data-free
 * messages only, so file contents can never end up in a log or error report.
 */
export class ImportError extends Error {}

export type Field = "name" | "title" | "department" | "org" | "salary" | "responsibilities";

export const FIELDS: { key: Field; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "title", label: "Job title" },
  { key: "department", label: "Department" },
  { key: "org", label: "Organization" },
  { key: "salary", label: "Salary" },
  { key: "responsibilities", label: "Responsibilities" },
];

export type Table = { headers: string[]; rows: string[][] };
export type Mapping = Record<Field, number>;

export const TEMPLATE_HEADERS = [
  "Name",
  "Job Title",
  "Department",
  "Organization",
  "Annual Salary",
  "Responsibilities",
];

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
      name: ["Employee Name", "Name", "Preferred Name"],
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
    "Description",
  ],
};

const headerKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

const EXACT_ORDER: Field[] = ["name", "title", "department", "org", "salary", "responsibilities"];
const LOOSE_ORDER: Field[] = ["responsibilities", "salary", "department", "title", "org", "name"];
const LOOSE_BLOCK: Partial<Record<Field, RegExp>> = {
  name: /manager|supervisor|reportsto|email|number|id$|code|date|type|status|department|company|team|file/,
  salary: /currency|frequency|type|date|effective|schedule/,
  title: /manager|supervisor|reportsto/,
};

export function autoMap(headers: string[], presetId: PresetId): Mapping {
  const preset = PRESETS.find((p) => p.id === presetId);
  const keys = headers.map(headerKey);
  const mapping: Mapping = {
    name: -1,
    title: -1,
    department: -1,
    org: -1,
    salary: -1,
    responsibilities: -1,
  };
  const used = new Set<number>();
  const candidates = (field: Field) =>
    [...(preset?.headers[field] ?? []), ...GENERIC[field]].map(headerKey);

  for (const field of EXACT_ORDER) {
    for (const candidate of candidates(field)) {
      const index = keys.findIndex((key, i) => key === candidate && !used.has(i));
      if (index >= 0) {
        mapping[field] = index;
        used.add(index);
        break;
      }
    }
  }
  for (const field of LOOSE_ORDER) {
    if (mapping[field] >= 0) continue;
    const block = LOOSE_BLOCK[field];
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

/** Turns raw rows (first row = headers) into a clean table. */
export function tableFromRows(raw: unknown[][]): Table {
  const rows = raw
    .map((row) => row.map((cell) => (cell == null ? "" : String(cell).trim())))
    .filter((row) => row.some((cell) => cell !== ""));
  const first = rows[0];
  if (!first || rows.length < 2) {
    throw new ImportError("We couldn't find a header row followed by at least one employee row.");
  }
  const width = Math.max(...rows.map((row) => row.length));
  const headers = Array.from({ length: width }, (_, i) => first[i] || `Column ${i + 1}`);
  const body = rows.slice(1).map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ""));

  // "First name" + "Last name" exports: add a combined column so names map cleanly.
  const keys = headers.map(headerKey);
  const hasFull = keys.some((k) => ["name", "fullname", "employeename"].includes(k));
  const firstIdx = keys.findIndex((k) => ["firstname", "givenname", "legalfirstname"].includes(k));
  const lastIdx = keys.findIndex((k) =>
    ["lastname", "surname", "familyname", "legallastname"].includes(k),
  );
  if (!hasFull && firstIdx >= 0 && lastIdx >= 0) {
    headers.push("Full Name");
    for (const row of body) row.push(`${row[firstIdx] ?? ""} ${row[lastIdx] ?? ""}`.trim());
  }
  return { headers, rows: body };
}

export function tableFromJson(value: unknown): Table {
  let list: unknown = value;
  if (!Array.isArray(list) && typeof list === "object" && list !== null) {
    list = Object.values(list).find((v) => Array.isArray(v));
  }
  if (!Array.isArray(list) || list.length === 0) {
    throw new ImportError("The JSON file needs to contain a list of employees.");
  }
  const records = list.filter(
    (item): item is Record<string, unknown> =>
      typeof item === "object" && item !== null && !Array.isArray(item),
  );
  if (records.length === 0) {
    throw new ImportError("The JSON file needs to contain a list of employee records.");
  }
  const headers: string[] = [];
  for (const record of records) {
    for (const key of Object.keys(record)) if (!headers.includes(key)) headers.push(key);
  }
  const cell = (v: unknown): string => {
    if (v == null) return "";
    if (Array.isArray(v)) return v.map((x) => String(x)).join("\n");
    if (typeof v === "object") return "";
    return String(v);
  };
  return tableFromRows([headers, ...records.map((record) => headers.map((h) => cell(record[h])))]);
}

export async function parseText(text: string): Promise<Table> {
  if (!text.trim()) throw new ImportError("There is nothing to import yet.");
  const Papa = (await import("papaparse")).default;
  let data: unknown[][];
  try {
    const result = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
      skipEmptyLines: "greedy",
      ...(text.includes("\t") ? { delimiter: "\t" } : {}),
    });
    data = result.data;
  } catch {
    throw new ImportError("We couldn't read that as a table. Check it has one row per employee.");
  }
  return tableFromRows(data);
}

export async function parseFile(file: File): Promise<Table> {
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  if (extension === "json") {
    let value: unknown;
    try {
      value = JSON.parse(await file.text());
    } catch {
      throw new ImportError("That JSON file isn't valid. Check it was exported correctly.");
    }
    return tableFromJson(value);
  }
  if (extension === "xlsx" || extension === "xls") {
    let rows: unknown[][];
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheetName = workbook.SheetNames[0];
      const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
      if (!sheet) throw new Error("empty");
      rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: "" });
    } catch {
      throw new ImportError("We couldn't open that Excel file. Try saving it again as .xlsx or .csv.");
    }
    return tableFromRows(rows);
  }
  if (["csv", "tsv", "txt"].includes(extension)) {
    let text: string;
    try {
      text = await file.text();
    } catch {
      throw new ImportError("We couldn't read that file.");
    }
    return parseText(text);
  }
  throw new ImportError("Unsupported file type. Use CSV, XLSX, XLS or JSON.");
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

export function parseSalary(raw: string): { value: number; status: "ok" | "cleaned" | "missing" } {
  const text = raw.trim();
  if (!text) return { value: 0, status: "missing" };
  const compact = text.toLowerCase().replace(/[,\s'\u00a0]/g, "");
  const match = compact.match(/(\d+(?:\.\d+)?)(k|m)?/);
  const digits = match?.[1];
  if (!digits) return { value: 0, status: "missing" };
  const multiplier = match?.[2] === "k" ? 1_000 : match?.[2] === "m" ? 1_000_000 : 1;
  const value = Math.round(Number(digits) * multiplier);
  if (!Number.isFinite(value)) return { value: 0, status: "missing" };
  return { value, status: /^\d+(\.\d+)?$/.test(text) ? "ok" : "cleaned" };
}

export type ImportSource = { table: Table; mapping: Mapping; fileOrg: Org };

export type ImportIssues = {
  missingSalary: number;
  cleanedSalary: number;
  duplicates: number;
  noResponsibilities: number;
  orgNote: string | null;
};

const roleId = (label: string) => {
  const word = label.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/)[0] ?? "";
  if (!word) return "Role";
  return (word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).slice(0, 14);
};

export function buildAll(
  sources: ImportSource[],
  options: { anonymize: boolean; startIndex: number; makeId?: () => string },
): { employees: Employee[]; issues: ImportIssues } {
  const makeId = options.makeId ?? (() => crypto.randomUUID());
  const issues: ImportIssues = {
    missingSalary: 0,
    cleanedSalary: 0,
    duplicates: 0,
    noResponsibilities: 0,
    orgNote: null,
  };
  const employees: Employee[] = [];
  const seenRows = new Set<string>();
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

  for (const source of sources) {
    const { mapping } = source;
    for (const row of source.table.rows) {
      const get = (field: Field) => (mapping[field] >= 0 ? (row[mapping[field]] ?? "").trim() : "");
      const title = get("title");
      const department = get("department");
      const rawName = get("name");
      const responsibilities = splitResponsibilities(get("responsibilities"));
      const salary = parseSalary(get("salary"));
      const orgValue = get("org");
      const org = mapping.org >= 0 ? orgFrom(orgValue, source.fileOrg) : source.fileOrg;

      const flags: string[] = [];
      if (salary.status === "missing") {
        issues.missingSalary++;
        flags.push("No salary: counted as 0");
      } else if (salary.status === "cleaned") {
        issues.cleanedSalary++;
      }
      if (responsibilities.length === 0) {
        issues.noResponsibilities++;
        flags.push("No responsibilities");
      }
      const rowKey = [rawName, title, department, org, salary.value, responsibilities.join("|")]
        .join("¦")
        .toLowerCase();
      if (seenRows.has(rowKey)) {
        issues.duplicates++;
        flags.push("Possible duplicate row");
      }
      seenRows.add(rowKey);

      let name: string;
      if (options.anonymize) {
        const prefix = roleId(department || title);
        const count = (roleCounters.get(prefix) ?? 0) + 1;
        roleCounters.set(prefix, count);
        name = `${prefix}-${String(count).padStart(2, "0")}`;
      } else if (rawName) {
        name = rawName;
      } else {
        unnamed++;
        name = `Employee ${unnamed}`;
      }

      employees.push({
        id: makeId(),
        name,
        title: title || "Unspecified role",
        department: department || "Unassigned",
        org,
        salary: salary.value,
        responsibilities,
        ...(flags.length > 0 ? { flags } : {}),
      });
    }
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
  if (issues.cleanedSalary > 0) {
    messages.push(
      `${rows(issues.cleanedSalary)} had currency symbols, commas or text in the salary. They were cleaned to plain numbers.`,
    );
  }
  if (issues.duplicates > 0) {
    messages.push(
      `${rows(issues.duplicates)} look like duplicates. They are imported but flagged so you can check them.`,
    );
  }
  if (issues.noResponsibilities > 0) {
    messages.push(
      `${rows(issues.noResponsibilities)} have no responsibilities, so they can't be checked for overlaps.`,
    );
  }
  if (issues.orgNote) messages.push(issues.orgNote);
  return messages;
}

export const employeesToRows = (employees: Employee[]): string[][] =>
  employees.map((e) => [
    e.name,
    e.title,
    e.department,
    e.org === "acquirer" ? "Acquirer" : "Target",
    String(e.salary),
    e.responsibilities.join("; "),
  ]);
