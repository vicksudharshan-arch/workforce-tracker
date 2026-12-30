import { findOverlaps, normalize, type Employee } from "./ma-tracker";

export type RoleStatus = "consolidated" | "removed";
export type CostMethod = "split" | "removed";

export const CURRENCIES = ["USD", "EUR", "GBP", "INR", "SGD", "AED"] as const;
export type Currency = (typeof CURRENCIES)[number];

export type Scenario = {
  id: string;
  name: string;
  employees: Employee[];
  /** Overlap key -> id of the person chosen to keep that responsibility. */
  keepers: Record<string, string>;
  /** Employee id -> what happens to that role in this scenario. */
  roleStatus: Record<string, RoleStatus>;
  /** Overlap key -> intentional shared coverage (shift cover, backup): never counted as redundant. */
  shared?: Record<string, true>;
  /** Overlap key -> the duty is consolidated with its owner; the other owners hand it over. */
  merged?: Record<string, true>;
};

export type AnalysisMode = "merger" | "department";
export const isMode = (value: unknown): value is AnalysisMode =>
  value === "merger" || value === "department";

/**
 * Each review type has its own kinds of decisions. Mergers decide on roles
 * (consolidated / removed); department reviews decide on duties (consolidate
 * with one owner / intentional shared coverage) and never remove people.
 */
export function scenarioForMode(scenario: Scenario, mode: AnalysisMode): Scenario {
  const { shared, merged, ...rest } = scenario;
  if (mode === "merger") return rest;
  return { ...rest, roleStatus: {}, ...(shared ? { shared } : {}), ...(merged ? { merged } : {}) };
}

/** Rewrites AI-matched wordings to one shared label and drops repeats within a person. */
export function canonicalEmployees(employees: Employee[], alias: Map<string, string>): Employee[] {
  return employees.map((employee) => {
    const seen = new Set<string>();
    const responsibilities: string[] = [];
    for (const responsibility of employee.responsibilities) {
      const label = alias.get(normalize(responsibility)) ?? responsibility;
      const key = normalize(label);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      responsibilities.push(label);
    }
    return { ...employee, responsibilities };
  });
}

export type MatchGroup = {
  id: string;
  phrases: string[];
  status: "pending" | "accepted" | "rejected";
};

export const METHOD_INFO: Record<CostMethod, { label: string; explanation: string }> = {
  split: {
    label: "Split salary across duties",
    explanation:
      "Each person's salary is divided evenly across their responsibilities, and for every duplicated duty everyone except the person who keeps it counts as redundant cost.",
  },
  removed: {
    label: "Full salary of removed roles only",
    explanation:
      'Only roles you mark as "Removed" count, at their full salary; anything you have not decided on counts as zero.',
  },
};

/** Display only: amounts are never converted between currencies. */
export const formatMoney = (value: number, currency: Currency) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);

export const groupKey = (phrases: string[]) => phrases.map(normalize).sort().join("|");

/** Maps each normalized phrase of an accepted AI group to one shared label. */
export function buildAliasMap(groups: MatchGroup[]): Map<string, string> {
  const alias = new Map<string, string>();
  for (const group of groups) {
    if (group.status !== "accepted" || group.phrases.length < 2) continue;
    const label = [...group.phrases].sort((a, b) => a.length - b.length)[0];
    if (!label) continue;
    for (const phrase of group.phrases) alias.set(normalize(phrase), label);
  }
  return alias;
}

/** Unique responsibility phrases only. This is the full payload of AI matching. */
export function uniquePhrases(scenarios: Scenario[]): string[] {
  const seen = new Map<string, string>();
  for (const scenario of scenarios) {
    for (const employee of scenario.employees) {
      for (const responsibility of employee.responsibilities) {
        const key = normalize(responsibility);
        if (key && !seen.has(key)) seen.set(key, responsibility.trim());
      }
    }
  }
  return Array.from(seen.values());
}

export type SimOverlap = {
  key: string;
  responsibility: string;
  owners: Employee[];
  crossOrg: boolean;
  totalSalary: number;
  /** True when owners word this duty differently and an accepted AI group joined them. */
  aiMatched: boolean;
  phrases: string[];
  keeperId: string | null;
  keeperChosen: boolean;
  resolved: boolean;
  /** Marked as intentional shared coverage: costs nothing and is not an open overlap. */
  shared: boolean;
  /** Consolidated with the keeper: the other owners hand this duty over. */
  merged: boolean;
  redundantCost: number;
};

export type SimResult = {
  overlaps: SimOverlap[];
  headcount: number;
  remainingHeadcount: number;
  payroll: number;
  remainingPayroll: number;
  redundant: number;
  openOverlaps: number;
  sharedCount: number;
  mergedCount: number;
  removedCount: number;
  consolidatedCount: number;
  duplicatedPeople: number;
  responsibilityCount: number;
};

export function simulate(
  scenario: Scenario,
  method: CostMethod,
  alias: Map<string, string> = new Map(),
): SimResult {
  const original = new Map(scenario.employees.map((e) => [e.id, e]));
  // Rewrite AI-matched wordings to one label, then reuse the base overlap logic unchanged.
  const canonical = canonicalEmployees(scenario.employees, alias);

  const costOf = (person: Employee) => person.salary / Math.max(1, person.responsibilities.length);
  const statusOf = (id: string) => scenario.roleStatus[id];

  const overlaps: SimOverlap[] = findOverlaps(canonical).map((overlap) => {
    const key = normalize(overlap.responsibility);
    const active = overlap.employees.filter((person) => !statusOf(person.id));
    const chosen = scenario.keepers[key];
    const keeperChosen = chosen !== undefined && active.some((p) => p.id === chosen);
    // Default keeper: the cheapest allocated cost, as in findOverlaps.
    const cheapest = [...active].sort((a, b) => costOf(a) - costOf(b))[0];
    const keeperId = keeperChosen ? chosen : (cheapest?.id ?? null);
    const shared = scenario.shared?.[key] === true;
    const merged = !shared && scenario.merged?.[key] === true && active.length >= 2;
    const resolved = active.length < 2 || merged;

    const splitCost = resolved || shared
      ? 0
      : active.filter((p) => p.id !== keeperId).reduce((sum, p) => sum + costOf(p), 0);
    const removedCost = overlap.employees
      .filter((p) => statusOf(p.id) === "removed")
      .reduce((sum, p) => sum + p.salary, 0);

    const phrases = new Set<string>();
    for (const person of overlap.employees) {
      for (const responsibility of original.get(person.id)?.responsibilities ?? []) {
        const label = alias.get(normalize(responsibility)) ?? responsibility;
        if (normalize(label) === key) phrases.add(responsibility.trim());
      }
    }
    const distinct = new Set(Array.from(phrases).map(normalize));

    return {
      key,
      responsibility: overlap.responsibility,
      owners: overlap.employees,
      crossOrg: overlap.crossOrg,
      totalSalary: overlap.totalSalary,
      aiMatched: distinct.size > 1,
      phrases: Array.from(phrases),
      keeperId,
      keeperChosen,
      resolved,
      shared,
      merged,
      redundantCost: method === "split" ? splitCost : removedCost,
    };
  });

  const removed = scenario.employees.filter((e) => statusOf(e.id) === "removed");
  const consolidated = scenario.employees.filter((e) => statusOf(e.id) === "consolidated");
  const payroll = scenario.employees.reduce((sum, e) => sum + e.salary, 0);
  const removedPayroll = removed.reduce((sum, e) => sum + e.salary, 0);

  return {
    overlaps,
    headcount: scenario.employees.length,
    remainingHeadcount: scenario.employees.length - removed.length,
    payroll,
    remainingPayroll: payroll - removedPayroll,
    redundant:
      method === "split" ? overlaps.reduce((sum, o) => sum + o.redundantCost, 0) : removedPayroll,
    openOverlaps: overlaps.filter((o) => !o.resolved && !o.shared).length,
    sharedCount: overlaps.filter((o) => o.shared).length,
    mergedCount: overlaps.filter((o) => o.merged).length,
    removedCount: removed.length,
    consolidatedCount: consolidated.length,
    duplicatedPeople: new Set(overlaps.flatMap((o) => o.owners.map((e) => e.id))).size,
    responsibilityCount: new Set(canonical.flatMap((e) => e.responsibilities.map(normalize))).size,
  };
}

export type ComparisonRow = {
  id: string;
  name: string;
  isBase: boolean;
  headcount: number;
  payroll: number;
  overlaps: number;
  redundant: number;
  /** Payroll saved compared with the base case (the first scenario). */
  savings: number;
  /** Estimated duplicated cost no longer open, compared with the base case. */
  costFreed: number;
};

export function compareScenarios(
  scenarios: Scenario[],
  method: CostMethod,
  alias: Map<string, string> = new Map(),
): ComparisonRow[] {
  const results = scenarios.map((scenario) => ({ scenario, sim: simulate(scenario, method, alias) }));
  const basePayroll = results[0]?.sim.remainingPayroll ?? 0;
  const baseRedundant = results[0]?.sim.redundant ?? 0;
  return results.map(({ scenario, sim }, index) => ({
    id: scenario.id,
    name: scenario.name,
    isBase: index === 0,
    headcount: sim.remainingHeadcount,
    payroll: sim.remainingPayroll,
    overlaps: sim.openOverlaps,
    redundant: sim.redundant,
    savings: basePayroll - sim.remainingPayroll,
    costFreed: baseRedundant - sim.redundant,
  }));
}
