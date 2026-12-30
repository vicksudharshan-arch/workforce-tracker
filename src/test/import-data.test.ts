import { describe, expect, it } from "vitest";

import {
  autoMap,
  buildAll,
  decodeText,
  issueMessages,
  parsePay,
  parseSalary,
  tableFromJson,
  usesOrgColumn,
  splitResponsibilities,
  tableFromRows,
} from "@/lib/import-data";
import { scrub, setSensitiveTerms } from "@/lib/privacy";

describe("responsibilities parsing", () => {
  it("splits on commas, semicolons and new lines", () => {
    expect(splitResponsibilities("Recruiting, Onboarding; Payroll oversight\nBenefits")).toEqual([
      "Recruiting",
      "Onboarding",
      "Payroll oversight",
      "Benefits",
    ]);
  });
  it("splits bullets and numbered lists", () => {
    expect(splitResponsibilities("• Recruiting\n- Onboarding\n* Payroll")).toEqual(["Recruiting", "Onboarding", "Payroll"]);
    expect(splitResponsibilities("1. Recruiting 2. Onboarding 3) Payroll")).toEqual(["Recruiting", "Onboarding", "Payroll"]);
  });
  it("splits a job description paragraph into sentences", () => {
    expect(
      splitResponsibilities(
        "Leads the monthly close process, including reconciliations and accruals. Prepares board reporting packs. Owns the annual budget cycle.",
      ),
    ).toEqual([
      "Leads the monthly close process, including reconciliations and accruals",
      "Prepares board reporting packs",
      "Owns the annual budget cycle",
    ]);
  });
});

describe("salary validation", () => {
  it("treats a missing salary as 0", () => {
    expect(parseSalary("")).toEqual({ value: 0, status: "missing" });
    expect(parseSalary("n/a")).toEqual({ value: 0, status: "missing" });
  });
  it("strips currency symbols and commas", () => {
    expect(parseSalary("$245,000")).toEqual({ value: 245000, status: "cleaned" });
    expect(parseSalary("£ 98,500.00")).toEqual({ value: 98500, status: "cleaned" });
    expect(parseSalary("165000")).toEqual({ value: 165000, status: "ok" });
  });
});

describe("column mapping and import", () => {
  let n = 0;
  const makeId = () => `id-${++n}`;

  it("recognizes common header names", () => {
    const m = autoMap(["Worker", "Position", "Dept", "Base Pay", "Key Tasks", "Company"], "generic");
    expect(m).toMatchObject({ name: 0, title: 1, department: 2, salary: 3, responsibilities: 4, org: 5 });
  });
  it("uses preset header names", () => {
    const m = autoMap(["Employee ID", "Business Title", "Supervisory Organization", "Total Base Pay Annualized", "Legal Name"], "workday");
    expect(m.name).toBe(4);
    expect(m.title).toBe(1);
    expect(m.department).toBe(2);
    expect(m.salary).toBe(3);
  });
  it("numbers employees when there is no name column, flags missing salary and duplicates", () => {
    const table = tableFromRows([
      ["Job Title", "Department", "Salary", "Duties"],
      ["Analyst", "Finance", "", "Reporting"],
      ["Analyst", "Finance", "", "Reporting"],
    ]);
    const { employees, issues } = buildAll(
      [{ table, mapping: autoMap(table.headers, "generic"), fileOrg: "target" }],
      { anonymize: false, startIndex: 0, makeId },
    );
    expect(employees.map((e) => e.name)).toEqual(["Employee 1", "Employee 2"]);
    expect(employees.every((e) => e.org === "target" && e.salary === 0)).toBe(true);
    expect(issues.missingSalary).toBe(2);
    expect(issues.duplicates).toBe(1);
  });
  it("anonymizes names into role-based IDs", () => {
    const table = tableFromRows([
      ["Name", "Department", "Salary", "Responsibilities"],
      ["Dana Whitfield", "Finance", "100", "A"],
      ["Marcus Lee", "Finance", "100", "B"],
      ["Priya Raman", "HR", "100", "C"],
    ]);
    const { employees } = buildAll(
      [{ table, mapping: autoMap(table.headers, "generic"), fileOrg: "acquirer" }],
      { anonymize: true, startIndex: 0, makeId },
    );
    expect(employees.map((e) => e.name)).toEqual(["Finance-01", "Finance-02", "Hr-01"]);
  });
});

describe("pay formats", () => {
  it("reads thousands separators, European numbers and short forms", () => {
    expect(parsePay("85k").value).toBe(85000);
    expect(parsePay("€ 90.000,00").value).toBe(90000);
    expect(parsePay("120 000 EUR").value).toBe(120000);
    expect(parsePay("12,50,000").value).toBe(1250000);
    expect(parsePay("72,000 USD")).toMatchObject({ value: 72000, currency: "USD" });
    expect(parsePay("120000.00 USD").value).toBe(120000);
    expect(parsePay("1.2m").value).toBe(1200000);
  });
  it("recognizes hourly pay instead of reading it as a yearly salary", () => {
    expect(parsePay("$22.50/hr")).toMatchObject({ value: 22.5, period: "hour", currency: "USD" });
    expect(parsePay("30 per hour").period).toBe("hour");
    expect(parsePay("95,000 per year").period).toBe("year");
  });

  const build = (rows: string[][]) => {
    const table = tableFromRows(rows);
    return buildAll([{ table, mapping: autoMap(table.headers, "generic"), fileOrg: "acquirer" }], {
      anonymize: false,
      startIndex: 0,
      makeId: () => "x",
    });
  };
  it("flags hourly pay and counts it as 0, from the cell or from a pay type column", () => {
    const { employees, issues } = build([
      ["Name", "Salary", "Pay Type", "Duties"],
      ["Esra Yildiz", "$22.50/hr", "Hourly", "Helpdesk"],
      ["Hye-jin Park", "18", "Hourly", "Filing"],
      ["Farid Al-Sayed", "72000", "Salary", "Helpdesk"],
    ]);
    expect(employees.map((e) => e.salary)).toEqual([0, 0, 72000]);
    expect(issues.nonAnnual).toBe(2);
    expect(employees[0]?.flags?.[0]).toMatch(/^Hourly pay \(22\.5 per hour\)/);
    expect(employees[2]?.flags).toBeUndefined();
  });
  it("warns about mixed currencies without converting", () => {
    const { employees, issues } = build([
      ["Name", "Salary", "Duties"],
      ["A", "$100,000", "X"],
      ["B", "$90,000", "X"],
      ["C", "€ 80.000", "X"],
    ]);
    expect(issues.currencies).toEqual(["USD", "EUR"]);
    expect(employees.map((e) => e.salary)).toEqual([100000, 90000, 80000]);
    expect(employees[2]?.flags).toEqual(["Salary is in EUR: not converted"]);
    expect(issueMessages(issues).join(" ")).toMatch(/more than one currency \(USD, EUR\)/);
  });
  it("combines departments that differ only by capitals and flags repeated people", () => {
    const { employees, issues } = build([
      ["Name", "Title", "Dept", "Salary", "Duties"],
      ["Aiko Tanaka", "Manager", "finance", "100", "X"],
      ["Bo Lind", "Analyst", "Finance", "100", "X"],
      ["Cy Dunn", "Analyst", "Finance", "100", "X"],
      ["Aiko Tanaka", "Manager", "FINANCE", "200", "Y"],
    ]);
    expect(new Set(employees.map((e) => e.department))).toEqual(new Set(["Finance"]));
    expect(issues.departmentsCombined).toBe(1);
    expect(issues.duplicates).toBe(1);
    expect(employees[3]?.flags).toContain("Possible duplicate: same name and job title as another row");
  });
});

describe("file layouts", () => {
  it("finds the header under title rows, joins first and last names, drops empty columns and the total row", () => {
    const table = tableFromRows([
      ["People report"],
      ["Generated 2026-12-01"],
      [],
      ["First Name", "Last Name", "", "Job Title", "Annual Salary"],
      ["Ana", "Ruiz", "", "Analyst", "50000"],
      [],
      ["Total", "", "", "", "50000"],
    ]);
    expect(table.headers).toEqual(["First Name", "Last Name", "Job Title", "Annual Salary", "Full Name"]);
    expect(table.rows).toEqual([["Ana", "Ruiz", "Analyst", "50000", "Ana Ruiz"]]);
    expect(table.notes).toHaveLength(2);
  });
  it("reads nested JSON grouped by organization", () => {
    const person = (first: string, amount: number) => ({
      name: { first, last: "Test" },
      job: { title: "Analyst", department: "Finance" },
      compensation: { amount, currency: "USD" },
      responsibilities: ["Reporting", { label: "Budgeting" }],
    });
    const table = tableFromJson({
      meta: { tool: "made-up" },
      acquirer: { employees: [person("Ana", 100)] },
      target: { employees: [person("Bo", 200)] },
    });
    const { employees } = buildAll(
      [{ table, mapping: autoMap(table.headers, "generic"), fileOrg: "acquirer" }],
      { anonymize: false, startIndex: 0, makeId: () => "x" },
    );
    expect(employees.map((e) => [e.name, e.org, e.salary, e.title, e.department])).toEqual([
      ["Ana Test", "acquirer", 100, "Analyst", "Finance"],
      ["Bo Test", "target", 200, "Analyst", "Finance"],
    ]);
    expect(employees[0]?.responsibilities).toEqual(["Reporting", "Budgeting"]);
  });
  it("reads a list of companies that each hold their employees", () => {
    const table = tableFromJson({
      companies: [
        { name: "Acquirer Co", employees: [{ name: "Ana", salary: 1 }] },
        { name: "Target Co", employees: [{ name: "Bo", salary: 2 }] },
      ],
    });
    expect(table.rows).toEqual([
      ["Ana", "1", "Acquirer Co"],
      ["Bo", "2", "Target Co"],
    ]);
  });
  it("reads Windows-1252 text when a file is not UTF-8", () => {
    const notes: string[] = [];
    expect(decodeText(new Uint8Array([0x5a, 0x6f, 0xeb]).buffer, notes)).toBe("Zoë");
    expect(notes).toHaveLength(1);
    expect(decodeText(new TextEncoder().encode("Zoë Łukasz 李伟").buffer)).toBe("Zoë Łukasz 李伟");
  });
  it("uses the per-file side when the company column has one value for the whole file", () => {
    const table = tableFromRows([
      ["Name", "Company", "Salary"],
      ["Ana", "Northwind Ltd", "1"],
      ["Bo", "Northwind Ltd", "2"],
    ]);
    const mapping = autoMap(table.headers, "generic");
    expect(usesOrgColumn(table, mapping)).toBe(false);
    const { employees, issues } = buildAll([{ table, mapping, fileOrg: "target" }], {
      anonymize: false,
      startIndex: 0,
      makeId: () => "x",
    });
    expect(employees.every((e) => e.org === "target")).toBe(true);
    expect(issues.orgNote).toBeNull();
  });
});

describe("error report scrubbing", () => {
  it("removes employee data from text", () => {
    setSensitiveTerms(["Dana Whitfield", "Financial reporting"]);
    const out = scrub('Failed for Dana Whitfield (245000) doing financial reporting');
    expect(out).not.toMatch(/Dana|245000|financial reporting/i);
    setSensitiveTerms([]);
  });
});
