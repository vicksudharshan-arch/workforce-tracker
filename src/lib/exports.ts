import { GROUP_LABEL, departmentSeed, groupValue, type DepartmentInsights } from "./department";
import { ORG_LABEL, seedEmployees } from "./ma-tracker";
import { employeesToRows, templateHeaders } from "./import-data";
import type { AnalysisMode, ComparisonRow, Currency, SimResult } from "./simulation";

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

export function templateRows(kind: "blank" | "sample", mode: AnalysisMode): Cell[][] {
  const headers = templateHeaders(mode);
  if (kind === "blank") return [headers];
  return [headers, ...employeesToRows(mode === "department" ? departmentSeed : seedEmployees, mode)];
}

export function downloadTemplate(
  kind: "blank" | "sample",
  format: "csv" | "xlsx",
  mode: AnalysisMode = "merger",
) {
  const rows = templateRows(kind, mode);
  const name =
    mode === "department"
      ? kind === "blank"
        ? "workforce-tracker-department-template"
        : "workforce-tracker-department-sample"
      : kind === "blank"
        ? "workforce-tracker-merger-template"
        : "workforce-tracker-merger-sample";
  if (format === "csv") {
    downloadCsv(rows, `${name}.csv`);
    return Promise.resolve();
  }
  return downloadXlsx(rows, `${name}.xlsx`, "Employees");
}

export function overlapRows(sim: SimResult, insights?: DepartmentInsights): Cell[][] {
  if (insights) {
    const label = GROUP_LABEL[insights.groupBy];
    return [
      [
        "Responsibility",
        "Match type",
        "Wordings",
        "Owners",
        "Owner names",
        label.many,
        "Scope",
        "Owner (suggested or chosen)",
        "Status",
        "Combined salary of owners",
        "Estimated duplicated cost",
      ],
      ...sim.overlaps.map((o) => {
        const groups = insights.scope.get(o.key) ?? [];
        return [
          o.responsibility,
          o.aiMatched ? "AI match" : "Exact",
          o.phrases.join(" | "),
          o.owners.length,
          o.owners.map((p) => p.name).join("; "),
          groups.join("; "),
          groups.length > 1 ? `Across ${label.many.toLowerCase()}` : `Within one ${label.one.toLowerCase()}`,
          o.shared ? "" : (o.owners.find((p) => p.id === o.keeperId)?.name ?? ""),
          o.shared ? "Shared coverage (intentional)" : o.merged ? "Consolidated" : "Open",
          Math.round(o.totalSalary),
          Math.round(o.redundantCost),
        ];
      }),
    ];
  }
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

/** Responsibilities that only one person holds: nobody covers them if that person is away. */
export const keyPersonRows = (insights: DepartmentInsights): Cell[][] => [
  ["Responsibility", "Only owner", "Job title", GROUP_LABEL[insights.groupBy].one, "Note"],
  ...insights.singleOwner.map((item) => [
    item.responsibility,
    item.owner.name,
    item.owner.title,
    groupValue(item.owner, insights.groupBy),
    item.fromConsolidation ? "Single owner after consolidation in this scenario" : "",
  ]),
];

export const workloadRows = (insights: DepartmentInsights): Cell[][] => [
  [
    GROUP_LABEL[insights.groupBy].one,
    "People",
    "Total payroll",
    "Average duties per person",
    "Open overlaps within",
    "Open overlaps shared with others",
    "Single-owner responsibilities",
    "People with a heavy load",
  ],
  ...insights.groups.map((g) => [
    g.name,
    g.people,
    Math.round(g.payroll),
    Math.round(g.averageLoad * 10) / 10,
    g.within,
    g.across,
    g.singleOwner,
    g.heavy,
  ]),
];

export const comparisonRows = (rows: ComparisonRow[], mode: AnalysisMode = "merger"): Cell[][] =>
  mode === "department"
    ? [
        [
          "Scenario",
          "People",
          "Total payroll",
          "Open overlaps",
          "Estimated duplicated cost",
          "Estimated cost freed vs base case",
        ],
        ...rows.map((r) => [
          r.isBase ? `${r.name} (base case)` : r.name,
          r.headcount,
          Math.round(r.payroll),
          r.overlaps,
          Math.round(r.redundant),
          Math.round(r.costFreed),
        ]),
      ]
    : mergerComparisonRows(rows);

const mergerComparisonRows = (rows: ComparisonRow[]): Cell[][] => [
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
  /** Present for a department / team review. */
  insights?: DepartmentInsights;
}) {
  const { jsPDF } = await import("jspdf");
  const { sim, comparison, currency, insights } = input;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const left = 40;
  const right = 555;
  const bottom = 790;
  const money = (value: number) => `${currency} ${Math.round(value).toLocaleString("en-US")}`;
  // The PDF's built-in font only covers Western European letters. Other scripts
  // (Polish, Greek, Cyrillic, Chinese…) are drawn with the browser's own fonts.
  const LATIN = /^[\x20-\x7e\xa0-\xff]*$/;
  const measure = document.createElement("canvas").getContext("2d");
  const cssFont = (px: number) => {
    const style = doc.getFont().fontStyle;
    return `${style.includes("italic") ? "italic " : ""}${style.includes("bold") ? "bold " : ""}${px}px Helvetica, Arial, sans-serif`;
  };
  const widthOf = (text: string) => {
    if (LATIN.test(text) || !measure) return doc.getTextWidth(text);
    measure.font = cssFont(doc.getFontSize());
    return measure.measureText(text).width;
  };
  const put = (text: string, x: number, y: number, align?: "right") => {
    const canvas = LATIN.test(text) ? null : document.createElement("canvas");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) {
      const plain = text.replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
      if (align) doc.text(plain, x, y, { align });
      else doc.text(plain, x, y);
      return;
    }
    const scale = 4;
    const size = doc.getFontSize();
    const font = cssFont(size * scale);
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(text).width) + 2;
    canvas.height = Math.ceil(size * scale * 1.5);
    ctx.font = font;
    ctx.fillStyle = doc.getTextColor();
    ctx.fillText(text, 0, size * scale);
    const width = canvas.width / scale;
    doc.addImage(canvas, "PNG", align ? x - width : x, y - size, width, canvas.height / scale);
  };
  const fit = (text: string, width: number) => {
    if (widthOf(text) <= width) return text;
    let cut = text;
    while (cut.length > 1 && widthOf(`${cut}...`) > width) cut = cut.slice(0, -1);
    return `${cut}...`;
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(28, 42, 68);
  doc.text(`Workforce Tracker: ${insights ? "Department / team review" : "Merger / acquisition"} summary`, left, 56);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(95, 105, 125);
  put(
    fit(
      `Scenario: ${input.scenarioName}   |   ${new Date().toLocaleDateString("en-US", { dateStyle: "medium" })}   |   ${insights ? "Costs are estimates of duplicated effort" : `Cost method: ${input.methodLabel}`}`,
      right - left,
    ),
    left,
    74,
  );

  const stats: [string, string][] = insights
    ? [
        ["People", String(sim.headcount)],
        ["Total payroll", money(sim.payroll)],
        ["Open overlaps", String(sim.openOverlaps)],
        ["Est. duplicated cost", money(sim.redundant)],
      ]
    : [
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
  if (insights) {
    const label = GROUP_LABEL[insights.groupBy];
    doc.setFontSize(9.5);
    doc.setTextColor(40, 48, 66);
    doc.text(
      `Overlaps within one ${label.one.toLowerCase()}: ${insights.within}   |   Across ${label.many.toLowerCase()}: ${insights.across}   |   Shared coverage: ${sim.sharedCount}   |   Consolidated: ${sim.mergedCount}`,
      left,
      160,
    );
    doc.text(
      `Single-owner responsibilities (key-person risk): ${insights.singleOwner.length}   |   People with a heavy load (${insights.heavyFrom}+ duties): ${insights.heavy.length}`,
      left,
      174,
    );
    y = 200;
  }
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
        if (column.align === "right") put(text, x + column.width - 4, y, "right");
        else put(text, x, y);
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
      { label: insights ? "PEOPLE" : "HEADCOUNT", width: 60, align: "right" },
      { label: "PAYROLL", width: 90, align: "right" },
      { label: "OVERLAPS", width: 55, align: "right" },
      { label: insights ? "EST. COST" : "REDUNDANT", width: 70, align: "right" },
      { label: insights ? "FREED VS BASE" : "SAVINGS VS BASE", width: 90, align: "right" },
    ],
    comparison.map((r) => [
      r.isBase ? `${r.name} (base)` : r.name,
      String(r.headcount),
      money(r.payroll),
      String(r.overlaps),
      money(r.redundant),
      r.isBase ? "-" : money(insights ? r.costFreed : r.savings),
    ]),
    330,
  );

  table(
    "Duplicated responsibilities",
    [
      { label: "RESPONSIBILITY", width: 150 },
      { label: "OWNERS", width: 180 },
      { label: insights ? "OWNER" : "KEEPER", width: 95 },
      { label: insights ? "EST. COST" : "REDUNDANT", width: 90, align: "right" },
    ],
    sim.overlaps.map((o) => [
      `${o.responsibility}${o.aiMatched ? " (AI match)" : ""}`,
      o.owners.map((p) => p.name).join(", "),
      o.shared
        ? "Shared coverage"
        : o.resolved && !o.merged
          ? "Resolved"
          : (o.owners.find((p) => p.id === o.keeperId)?.name ?? ""),
      money(o.redundantCost),
    ]),
    40,
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(125, 133, 150);
  doc.text(
    "Workforce Tracker. Generated in your browser. No employee data was uploaded. Figures are estimates for planning only.",
    left,
    815,
  );

  downloadBlob(doc.output("blob"), insights ? "workforce-tracker-department-summary.pdf" : "workforce-tracker-merger-summary.pdf");
}
