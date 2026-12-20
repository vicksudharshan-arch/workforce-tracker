import { ORG_LABEL, seedEmployees } from "./ma-tracker";
import { TEMPLATE_HEADERS, employeesToRows } from "./import-data";
import type { ComparisonRow, Currency, SimResult } from "./simulation";

/** All files are generated in the browser from in-memory data. */
type Cell = string | number;

const csvCell = (value: Cell) => {
  let text = String(value);
  // Stop spreadsheet apps from running a cell as a formula.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (rows: Cell[][]) => rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const downloadCsv = (rows: Cell[][], filename: string) =>
  downloadBlob(new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8" }), filename);

export async function downloadXlsx(rows: Cell[][], filename: string, sheetName: string) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), sheetName);
  const data = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  downloadBlob(
    new Blob([data], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename,
  );
}

const sampleRows = (): Cell[][] => [TEMPLATE_HEADERS, ...employeesToRows(seedEmployees)];

export function downloadTemplate(kind: "blank" | "sample", format: "csv" | "xlsx") {
  const rows = kind === "blank" ? [TEMPLATE_HEADERS] : sampleRows();
  const name = kind === "blank" ? "employee-template" : "sample-merger-scenario";
  if (format === "csv") {
    downloadCsv(rows, `${name}.csv`);
    return Promise.resolve();
  }
  return downloadXlsx(rows, `${name}.xlsx`, "Employees");
}

export function overlapRows(sim: SimResult): Cell[][] {
  const nameOf = (id: string | null, owners: SimResult["overlaps"][number]["owners"]) =>
    owners.find((o) => o.id === id)?.name ?? "";
  return [
    [
      "Responsibility",
      "Match type",
      "Wordings",
      "Owners",
      "Owner names",
      "Organizations",
      "Cross-entity",
      "Keeper",
      "Status",
      "Total salary exposure",
      "Redundant cost",
    ],
    ...sim.overlaps.map((o) => [
      o.responsibility,
      o.aiMatched ? "AI match" : "Exact",
      o.phrases.join(" | "),
      o.owners.length,
      o.owners.map((p) => p.name).join("; "),
      Array.from(new Set(o.owners.map((p) => ORG_LABEL[p.org]))).join("; "),
      o.crossOrg ? "Yes" : "No",
      o.resolved ? "" : nameOf(o.keeperId, o.owners),
      o.resolved ? "Resolved" : "Open",
      Math.round(o.totalSalary),
      Math.round(o.redundantCost),
    ]),
  ];
}

export const comparisonRows = (rows: ComparisonRow[]): Cell[][] => [
  ["Scenario", "Headcount", "Total payroll", "Overlaps", "Redundant cost", "Savings vs base case"],
  ...rows.map((r) => [
    r.isBase ? `${r.name} (base case)` : r.name,
    r.headcount,
    Math.round(r.payroll),
    r.overlaps,
    Math.round(r.redundant),
    Math.round(r.savings),
  ]),
];

type Column = { label: string; width: number; align?: "right" };

export async function downloadSummaryPdf(input: {
  scenarioName: string;
  methodLabel: string;
  currency: Currency;
  sim: SimResult;
  comparison: ComparisonRow[];
}) {
  const { jsPDF } = await import("jspdf");
  const { sim, comparison, currency } = input;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const left = 40;
  const right = 555;
  const bottom = 790;
  const money = (value: number) => `${currency} ${Math.round(value).toLocaleString("en-US")}`;
  const fit = (text: string, width: number) => {
    if (doc.getTextWidth(text) <= width) return text;
    let cut = text;
    while (cut.length > 1 && doc.getTextWidth(`${cut}...`) > width) cut = cut.slice(0, -1);
    return `${cut}...`;
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(28, 42, 68);
  doc.text("Merger role overlap summary", left, 56);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(95, 105, 125);
  doc.text(
    fit(
      `Scenario: ${input.scenarioName}   |   ${new Date().toLocaleDateString("en-US", { dateStyle: "medium" })}   |   Cost method: ${input.methodLabel}`,
      right - left,
    ),
    left,
    74,
  );

  const stats: [string, string][] = [
    ["Remaining headcount", `${sim.remainingHeadcount} of ${sim.headcount}`],
    ["Remaining payroll", money(sim.remainingPayroll)],
    ["Open overlaps", String(sim.openOverlaps)],
    ["Redundant cost", money(sim.redundant)],
  ];
  const boxWidth = (right - left - 30) / 4;
  stats.forEach(([label, value], i) => {
    const x = left + i * (boxWidth + 10);
    doc.setDrawColor(215, 221, 232);
    doc.setFillColor(245, 247, 251);
    doc.roundedRect(x, 90, boxWidth, 50, 4, 4, "FD");
    doc.setFontSize(7.5);
    doc.setTextColor(95, 105, 125);
    doc.text(label.toUpperCase(), x + 8, 106);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(28, 42, 68);
    doc.text(fit(value, boxWidth - 16), x + 8, 126);
    doc.setFont("helvetica", "normal");
  });

  let y = 170;
  const table = (title: string, columns: Column[], rows: string[][], reserve: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(28, 42, 68);
    doc.text(title, left, y);
    y += 16;
    const drawRow = (cells: string[], header: boolean) => {
      let x = left;
      doc.setFont("helvetica", header ? "bold" : "normal");
      doc.setFontSize(header ? 8 : 9);
      if (header) doc.setTextColor(95, 105, 125);
      else doc.setTextColor(40, 48, 66);
      columns.forEach((column, i) => {
        const text = fit(cells[i] ?? "", column.width - 8);
        if (column.align === "right") doc.text(text, x + column.width - 4, y, { align: "right" });
        else doc.text(text, x, y);
        x += column.width;
      });
      doc.setDrawColor(228, 232, 240);
      doc.line(left, y + 5, right, y + 5);
      y += 16;
    };
    drawRow(
      columns.map((c) => c.label),
      true,
    );
    let drawn = 0;
    for (const row of rows) {
      if (y > bottom - reserve) break;
      drawRow(row, false);
      drawn++;
    }
    if (drawn < rows.length) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(95, 105, 125);
      doc.text(`+ ${rows.length - drawn} more. See the CSV export for the full list.`, left, y);
      y += 14;
    }
    y += 14;
  };

  table(
    "Scenario comparison",
    [
      { label: "SCENARIO", width: 150 },
      { label: "HEADCOUNT", width: 60, align: "right" },
      { label: "PAYROLL", width: 90, align: "right" },
      { label: "OVERLAPS", width: 55, align: "right" },
      { label: "REDUNDANT", width: 70, align: "right" },
      { label: "SAVINGS VS BASE", width: 90, align: "right" },
    ],
    comparison.map((r) => [
      r.isBase ? `${r.name} (base)` : r.name,
      String(r.headcount),
      money(r.payroll),
      String(r.overlaps),
      money(r.redundant),
      r.isBase ? "-" : money(r.savings),
    ]),
    330,
  );

  table(
    "Duplicated responsibilities",
    [
      { label: "RESPONSIBILITY", width: 150 },
      { label: "OWNERS", width: 180 },
      { label: "KEEPER", width: 95 },
      { label: "REDUNDANT", width: 90, align: "right" },
    ],
    sim.overlaps.map((o) => [
      `${o.responsibility}${o.aiMatched ? " (AI match)" : ""}`,
      o.owners.map((p) => p.name).join(", "),
      o.resolved ? "Resolved" : (o.owners.find((p) => p.id === o.keeperId)?.name ?? ""),
      money(o.redundantCost),
    ]),
    40,
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(125, 133, 150);
  doc.text(
    "Generated in your browser. No employee data was uploaded. Figures are estimates for planning only.",
    left,
    815,
  );

  downloadBlob(doc.output("blob"), "merger-overlap-summary.pdf");
}
