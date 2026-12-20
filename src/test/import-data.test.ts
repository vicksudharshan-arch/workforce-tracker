import { describe, expect, it } from "vitest";

import {
  autoMap,
  buildAll,
  parseSalary,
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
    expect(m).toEqual({ name: 0, title: 1, department: 2, salary: 3, responsibilities: 4, org: 5 });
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

describe("error report scrubbing", () => {
  it("removes employee data from text", () => {
    setSensitiveTerms(["Dana Whitfield", "Financial reporting"]);
    const out = scrub('Failed for Dana Whitfield (245000) doing financial reporting');
    expect(out).not.toMatch(/Dana|245000|financial reporting/i);
    setSensitiveTerms([]);
  });
});
