import { describe, expect, it } from "vitest";

import { departmentInsights, departmentSeed } from "@/lib/department";
import { templateRows } from "@/lib/exports";
import { autoMap, buildAll, issueMessages, tableFromRows } from "@/lib/import-data";
import { compareScenarios, scenarioForMode, simulate, type Scenario } from "@/lib/simulation";

const scenario = (patch: Partial<Scenario> = {}): Scenario => ({
  id: "s",
  name: "Base case",
  employees: departmentSeed,
  keepers: {},
  roleStatus: {},
  ...patch,
});
const review = (patch: Partial<Scenario> = {}) => {
  const s = scenarioForMode(scenario(patch), "department");
  const sim = simulate(s, "split");
  return { sim, insights: departmentInsights(s, sim, new Map(), "team") };
};

describe("department / team review", () => {
  it("finds duplicated duties and the estimated duplicated cost in the sample", () => {
    const { sim } = review();
    expect(sim.headcount).toBe(12);
    expect(sim.payroll).toBe(633000);
    expect(sim.overlaps).toHaveLength(11);
    expect(sim.responsibilityCount).toBe(16);
    // Hand-calculated: salary split evenly across duties, everyone except the cheapest owner counts.
    expect(sim.redundant).toBeCloseTo(385500, 4);
  });

  it("splits overlaps into within one team and across teams", () => {
    const { insights } = review();
    expect(insights.within).toBe(8);
    expect(insights.across).toBe(3);
    expect(insights.scope.get("refund requests")).toEqual(["Billing", "Support"]);
    expect(insights.scope.get("ticket triage")).toEqual(["Support"]);
    const support = insights.groups.find((g) => g.name === "Support");
    expect(support).toMatchObject({ people: 5, payroll: 262000, within: 3, across: 3, singleOwner: 2, heavy: 0 });
    expect(support?.averageLoad).toBeCloseTo(3, 6);
    expect(insights.groups.find((g) => g.name === "Billing")).toMatchObject({ people: 4, within: 3, across: 2, heavy: 1 });
    expect(insights.groups.find((g) => g.name === "Onboarding")).toMatchObject({ people: 3, within: 2, across: 1 });
  });

  it("groups by location and manager too", () => {
    const s = scenarioForMode(scenario(), "department");
    const sim = simulate(s, "split");
    const byLocation = departmentInsights(s, sim, new Map(), "location");
    expect(byLocation.groups.map((g) => [g.name, g.people])).toEqual([
      ["Leeds", 7],
      ["Austin", 5],
    ]);
    // Ticket triage is held in Leeds (Ivo) and Austin (Mei); Dunning in Leeds (Omar) and Austin (Dev).
    expect(byLocation.scope.get("ticket triage")).toEqual(["Austin", "Leeds"]);
    const byManager = departmentInsights(s, sim, new Map(), "manager");
    expect(byManager.groups.find((g) => g.name === "Hannah Brandt")?.people).toBe(4);
    const bySub = departmentInsights(s, sim, new Map(), "subTeam");
    expect(bySub.groups.find((g) => g.name === "No sub-team")?.people).toBe(7);
  });

  it("lists single-owner responsibilities as key-person risk", () => {
    const { insights } = review();
    expect(insights.singleOwner.map((x) => x.responsibility).sort()).toEqual([
      "Billing system admin",
      "Onboarding playbook",
      "Support rota planning",
      "Support tooling admin",
      "Training webinars",
    ]);
    expect(insights.singleOwner.every((x) => !x.fromConsolidation)).toBe(true);
  });

  it("flags uneven workload against the typical number of duties", () => {
    const { insights } = review();
    expect(insights.typicalLoad).toBe(3);
    expect(insights.heavyFrom).toBe(5);
    expect(insights.lightUpTo).toBe(1);
    expect(insights.heavy.map((p) => p.name)).toEqual(["Omar Haddad"]);
    expect(insights.light.map((p) => p.name)).toEqual(["Tess Okafor"]);
  });

  it("intentional shared coverage is not counted as redundant", () => {
    const { sim, insights } = review({ shared: { "weekend on-call cover": true } });
    // Weekend cover: Hannah 18,000 + Mei 14,666.67 were counted; Ivo (14,000) was the owner.
    expect(sim.redundant).toBeCloseTo(385500 - 98000 / 3, 4);
    expect(sim.openOverlaps).toBe(10);
    expect(sim.sharedCount).toBe(1);
    expect(sim.overlaps.find((o) => o.key === "weekend on-call cover")?.redundantCost).toBe(0);
    expect(insights.within).toBe(7);
    // Still covered by three people, so it is not a key-person risk.
    expect(insights.singleOwner).toHaveLength(5);
  });

  it("consolidating a duty frees its estimated cost and shows the new single owner", () => {
    const { sim, insights } = review({ merged: { "invoice disputes": true } });
    expect(sim.redundant).toBeCloseTo(385500 - 46000, 4);
    expect(sim.openOverlaps).toBe(10);
    expect(sim.mergedCount).toBe(1);
    expect(sim.remainingHeadcount).toBe(12);
    expect(sim.remainingPayroll).toBe(633000);
    const risk = insights.singleOwner.find((x) => x.key === "invoice disputes");
    expect(risk?.owner.name).toBe("Omar Haddad");
    expect(risk?.fromConsolidation).toBe(true);
    expect(insights.load.get("d7")).toBe(1);
    expect(insights.load.get("d6")).toBe(6);
  });

  it("the chosen owner keeps a consolidated duty", () => {
    const { insights } = review({ merged: { "invoice disputes": true }, keepers: { "invoice disputes": "d8" } });
    expect(insights.singleOwner.find((x) => x.key === "invoice disputes")?.owner.name).toBe("Dev Malhotra");
    expect(insights.load.get("d6")).toBe(5);
  });

  it("compares plans by estimated cost freed, with payroll unchanged", () => {
    const rows = compareScenarios(
      [scenario(), scenario({ id: "b", name: "Plan", merged: { "invoice disputes": true }, shared: { "weekend on-call cover": true } })].map(
        (s) => scenarioForMode(s, "department"),
      ),
      "split",
    );
    expect(rows[1]?.savings).toBe(0);
    expect(rows[1]?.costFreed).toBeCloseTo(46000 + 98000 / 3, 4);
    expect(rows[1]?.overlaps).toBe(9);
  });

  it("keeps the two review types' decisions apart", () => {
    const mixed = scenario({ roleStatus: { d6: "removed" }, shared: { "weekend on-call cover": true } });
    const department = simulate(scenarioForMode(mixed, "department"), "split");
    expect(department.remainingHeadcount).toBe(12);
    expect(department.sharedCount).toBe(1);
    const merger = simulate(scenarioForMode(mixed, "merger"), "split");
    expect(merger.remainingHeadcount).toBe(11);
    expect(merger.sharedCount).toBe(0);
  });
});

describe("department import", () => {
  const rows = [
    ["Employee Name", "Job Title", "Department", "Team", "Sub-team", "Office", "Reports To", "Company", "Annual Salary", "Duties"],
    ["Ana Ruiz", "Agent", "Operations", "Support", "Tier 1", "Leeds", "Kit Moss", "Northwind", "40000", "Ticket triage; Refunds"],
    ["Bo Chen", "Agent", "Operations", "support", "Tier 1", "leeds", "Kit Moss", "Northwind", "50000", "Ticket triage"],
    ["Cy Dale", "Analyst", "Operations", "Support ", "", "Leeds", "Kit Moss", "Contoso", "60000", "Refunds; Reporting"],
  ];
  const table = tableFromRows(rows);

  it("maps team, sub-team, location and manager columns", () => {
    const mapping = autoMap(table.headers, "generic", "department");
    expect(mapping).toMatchObject({ name: 0, title: 1, department: 2, team: 3, subTeam: 4, location: 5, manager: 6, salary: 8, responsibilities: 9, org: -1 });
    // The merger layout is unchanged: no team structure, organization from the Company column.
    expect(autoMap(table.headers, "generic")).toMatchObject({ department: 2, org: 7, team: -1, manager: -1 });
  });

  it("uses the Team column when there is no Department column", () => {
    const mapping = autoMap(["Name", "Team", "Squad", "Salary", "Tasks"], "generic", "department");
    expect(mapping).toMatchObject({ department: 1, team: -1, subTeam: 2 });
  });

  it("imports one organization and combines team spellings", () => {
    const { employees, issues } = buildAll(
      [{ table, mapping: autoMap(table.headers, "generic", "department"), fileOrg: "target" }],
      { anonymize: false, startIndex: 0, mode: "department", makeId: () => "x" },
    );
    expect(employees.map((e) => e.org)).toEqual(["acquirer", "acquirer", "acquirer"]);
    expect(employees.map((e) => e.team)).toEqual(["Support", "Support", "Support"]);
    expect(employees.map((e) => e.location)).toEqual(["Leeds", "Leeds", "Leeds"]);
    expect(employees[0]).toMatchObject({ subTeam: "Tier 1", manager: "Kit Moss" });
    expect(employees[2]?.subTeam).toBeUndefined();
    expect(issues.labelsCombined).toBe(2);
    expect(issues.orgNote).toBeNull();
    expect(issueMessages(issues).join(" ")).toContain("team, sub-team or location");
  });

  it("the department sample file round-trips through the template columns", () => {
    const [headers, ...body] = templateRows("sample", "department");
    const sample = tableFromRows([headers ?? [], ...body]);
    const { employees } = buildAll(
      [{ table: sample, mapping: autoMap(sample.headers, "generic", "department"), fileOrg: "acquirer" }],
      { anonymize: false, startIndex: 0, mode: "department" },
    );
    const sim = simulate({ id: "s", name: "s", employees, keepers: {}, roleStatus: {} }, "split");
    expect(employees).toHaveLength(12);
    expect(sim.redundant).toBeCloseTo(385500, 4);
    expect(employees[0]).toMatchObject({ team: "Support", subTeam: "Tier 2", location: "Leeds", manager: "Grace Adeyemi" });
  });
});
