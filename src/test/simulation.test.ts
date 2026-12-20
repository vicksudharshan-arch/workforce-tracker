import { describe, expect, it } from "vitest";

import { findOverlaps, seedEmployees, type Employee } from "@/lib/ma-tracker";
import {
  buildAliasMap,
  compareScenarios,
  simulate,
  uniquePhrases,
  type Scenario,
} from "@/lib/simulation";

const scenario = (patch: Partial<Scenario> = {}): Scenario => ({
  id: "s",
  name: "Base case",
  employees: seedEmployees,
  keepers: {},
  roleStatus: {},
  ...patch,
});

describe("what-if simulation", () => {
  it("matches the existing overlap logic when nothing is decided", () => {
    const base = findOverlaps(seedEmployees);
    const sim = simulate(scenario(), "split");
    expect(sim.overlaps.length).toBe(base.length);
    expect(sim.redundant).toBeCloseTo(
      base.reduce((sum, o) => sum + o.redundantCost, 0),
      6,
    );
    expect(sim.remainingHeadcount).toBe(7);
    expect(sim.remainingPayroll).toBe(1371000);
  });

  it("recalculates redundant cost when a different person keeps the duty", () => {
    // Financial reporting: Dana 245000/3, Marcus 198000/3. Default keeps Marcus (cheaper).
    const byDefault = simulate(scenario(), "split").overlaps.find((o) => o.key === "financial reporting");
    expect(byDefault?.redundantCost).toBeCloseTo(245000 / 3, 6);
    const picked = simulate(scenario({ keepers: { "financial reporting": "e2" } }), "split");
    expect(picked.overlaps.find((o) => o.key === "financial reporting")?.redundantCost).toBeCloseTo(245000 / 3, 6);
    const other = simulate(scenario({ keepers: { "financial reporting": "e1" } }), "split");
    expect(other.overlaps.find((o) => o.key === "financial reporting")?.redundantCost).toBeCloseTo(198000 / 3, 6);
  });

  it("removing a role lowers headcount and payroll and resolves its overlaps", () => {
    const sim = simulate(scenario({ roleStatus: { e2: "removed" } }), "split");
    expect(sim.remainingHeadcount).toBe(6);
    expect(sim.remainingPayroll).toBe(1371000 - 198000);
    expect(sim.overlaps.find((o) => o.key === "financial reporting")?.resolved).toBe(true);
    expect(sim.overlaps.find((o) => o.key === "financial reporting")?.redundantCost).toBe(0);
  });

  it("a consolidated role stays on payroll but no longer counts as an owner", () => {
    const sim = simulate(scenario({ roleStatus: { e2: "consolidated" } }), "split");
    expect(sim.remainingHeadcount).toBe(7);
    expect(sim.remainingPayroll).toBe(1371000);
    expect(sim.overlaps.find((o) => o.key === "budget planning")?.resolved).toBe(true);
  });

  it("full-salary method counts only removed roles, at full salary", () => {
    expect(simulate(scenario(), "removed").redundant).toBe(0);
    const sim = simulate(scenario({ roleStatus: { e2: "removed", e4: "removed", e3: "consolidated" } }), "removed");
    expect(sim.redundant).toBe(198000 + 121000);
  });

  it("compares scenarios against the base case", () => {
    const rows = compareScenarios(
      [scenario(), scenario({ id: "b", name: "Finance merged", roleStatus: { e2: "removed" } })],
      "split",
    );
    expect(rows[0]?.savings).toBe(0);
    expect(rows[1]?.savings).toBe(198000);
    expect(rows[1]?.headcount).toBe(6);
  });
});

describe("smart matching", () => {
  const people: Employee[] = [
    { id: "a", name: "A", title: "t", department: "d", org: "acquirer", salary: 100000, responsibilities: ["Financial reporting"] },
    { id: "b", name: "B", title: "t", department: "d", org: "target", salary: 80000, responsibilities: ["Prepares monthly financial statements"] },
  ];
  const groups = [
    { id: "g", phrases: ["Financial reporting", "Prepares monthly financial statements"], status: "accepted" as const },
  ];

  it("finds no overlap for different wording with exact matching", () => {
    expect(simulate(scenario({ employees: people }), "split").overlaps).toHaveLength(0);
  });

  it("an accepted AI group creates an overlap marked as AI match", () => {
    const sim = simulate(scenario({ employees: people }), "split", buildAliasMap(groups));
    expect(sim.overlaps).toHaveLength(1);
    expect(sim.overlaps[0]?.aiMatched).toBe(true);
    expect(sim.overlaps[0]?.redundantCost).toBe(100000);
  });

  it("pending or rejected groups do not affect results", () => {
    for (const status of ["pending", "rejected"] as const) {
      const alias = buildAliasMap([{ ...groups[0]!, status }]);
      expect(simulate(scenario({ employees: people }), "split", alias).overlaps).toHaveLength(0);
    }
  });

  it("sends only unique responsibility phrases", () => {
    const phrases = uniquePhrases([scenario()]);
    expect(phrases).toHaveLength(12);
    const personal = seedEmployees.flatMap((e) => [e.name, e.title, e.department, String(e.salary), e.org]);
    for (const phrase of phrases) expect(personal).not.toContain(phrase);
    expect(phrases.every((p) => seedEmployees.some((e) => e.responsibilities.includes(p)))).toBe(true);
  });
});
