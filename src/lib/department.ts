import { normalize, type Employee } from "./ma-tracker";
import { canonicalEmployees, type Scenario, type SimResult } from "./simulation";

/** Department / team review: grouping, key-person risk and workload. Runs in the browser only. */
export type GroupBy = "team" | "subTeam" | "location" | "manager";

export const GROUP_BYS: GroupBy[] = ["team", "subTeam", "location", "manager"];

export const GROUP_LABEL: Record<GroupBy, { one: string; many: string; none: string }> = {
  team: { one: "Team", many: "Teams", none: "No team" },
  subTeam: { one: "Sub-team", many: "Sub-teams", none: "No sub-team" },
  location: { one: "Location", many: "Locations", none: "No location" },
  manager: { one: "Manager", many: "Managers", none: "No manager" },
};

/** A person's team is their Team column, or their Department when the file has no Team column. */
export const teamOf = (employee: Employee) => employee.team || employee.department;

export function groupValue(employee: Employee, by: GroupBy): string {
  if (by === "team") return teamOf(employee) || GROUP_LABEL.team.none;
  return employee[by] || GROUP_LABEL[by].none;
}

export type GroupRow = {
  name: string;
  people: number;
  payroll: number;
  /** Average number of duties each person currently holds. */
  averageLoad: number;
  /** Open overlaps whose owners all sit in this group. */
  within: number;
  /** Open overlaps shared between this group and at least one other. */
  across: number;
  singleOwner: number;
  heavy: number;
};

export type SingleOwner = {
  key: string;
  responsibility: string;
  owner: Employee;
  /** True when the duty had several owners until it was consolidated in this scenario. */
  fromConsolidation: boolean;
};

export type DepartmentInsights = {
  groupBy: GroupBy;
  groups: GroupRow[];
  /** Overlap key -> the distinct groups its owners sit in. */
  scope: Map<string, string[]>;
  /** Open overlaps inside one group / spanning several. */
  within: number;
  across: number;
  singleOwner: SingleOwner[];
  /** Employee id -> number of duties currently held. */
  load: Map<string, number>;
  /** The median number of duties per person. */
  typicalLoad: number;
  /** A person holding at least this many duties carries a heavy load. */
  heavyFrom: number;
  /** A person holding at most this many duties carries a light load. */
  lightUpTo: number;
  heavy: Employee[];
  light: Employee[];
};

export function departmentInsights(
  scenario: Scenario,
  sim: SimResult,
  alias: Map<string, string>,
  groupBy: GroupBy,
): DepartmentInsights {
  const people = canonicalEmployees(scenario.employees, alias);
  const groupOf = new Map(people.map((p) => [p.id, groupValue(p, groupBy)]));
  const overlapByKey = new Map(sim.overlaps.map((o) => [o.key, o]));

  // Who still holds each duty once consolidations in this scenario are applied.
  const holds = (person: Employee, key: string) => {
    const overlap = overlapByKey.get(key);
    return !overlap || !overlap.merged || overlap.keeperId === person.id;
  };

  const load = new Map<string, number>();
  const owners = new Map<string, { label: string; all: number; holders: Employee[] }>();
  for (const person of people) {
    let count = 0;
    for (const responsibility of person.responsibilities) {
      const key = normalize(responsibility);
      const entry = owners.get(key) ?? { label: responsibility.trim(), all: 0, holders: [] };
      entry.all++;
      if (holds(person, key)) {
        entry.holders.push(person);
        count++;
      }
      owners.set(key, entry);
    }
    load.set(person.id, count);
  }

  const singleOwner: SingleOwner[] = [];
  for (const [key, entry] of owners) {
    const owner = entry.holders[0];
    if (entry.holders.length === 1 && owner) {
      singleOwner.push({ key, responsibility: entry.label, owner, fromConsolidation: entry.all > 1 });
    }
  }
  singleOwner.sort(
    (a, b) =>
      (groupOf.get(a.owner.id) ?? "").localeCompare(groupOf.get(b.owner.id) ?? "") ||
      a.owner.name.localeCompare(b.owner.name) ||
      a.responsibility.localeCompare(b.responsibility),
  );

  const loads = people.map((p) => load.get(p.id) ?? 0).sort((a, b) => a - b);
  const typicalLoad = loads[Math.floor((loads.length - 1) / 2)] ?? 0;
  const heavyFrom = Math.max(Math.ceil(typicalLoad * 1.5), typicalLoad + 2);
  const lightUpTo = Math.floor(typicalLoad / 2);
  const byLoad = (a: Employee, b: Employee) => (load.get(b.id) ?? 0) - (load.get(a.id) ?? 0);
  const heavy = people.filter((p) => (load.get(p.id) ?? 0) >= heavyFrom).sort(byLoad);
  const light =
    typicalLoad >= 2 ? people.filter((p) => (load.get(p.id) ?? 0) <= lightUpTo).sort(byLoad).reverse() : [];
  const heavyIds = new Set(heavy.map((p) => p.id));

  const rows = new Map<string, GroupRow & { duties: number }>();
  const row = (name: string) => {
    let entry = rows.get(name);
    if (!entry) {
      entry = { name, people: 0, payroll: 0, averageLoad: 0, within: 0, across: 0, singleOwner: 0, heavy: 0, duties: 0 };
      rows.set(name, entry);
    }
    return entry;
  };
  for (const person of people) {
    const entry = row(groupOf.get(person.id) ?? "");
    entry.people++;
    entry.payroll += person.salary;
    entry.duties += load.get(person.id) ?? 0;
    if (heavyIds.has(person.id)) entry.heavy++;
  }
  for (const item of singleOwner) row(groupOf.get(item.owner.id) ?? "").singleOwner++;

  const scope = new Map<string, string[]>();
  let within = 0;
  let across = 0;
  for (const overlap of sim.overlaps) {
    const names = Array.from(new Set(overlap.owners.map((p) => groupOf.get(p.id) ?? ""))).sort((a, b) =>
      a.localeCompare(b),
    );
    scope.set(overlap.key, names);
    if (overlap.resolved || overlap.shared) continue;
    if (names.length === 1) {
      within++;
      row(names[0] ?? "").within++;
    } else {
      across++;
      for (const name of names) row(name).across++;
    }
  }

  const groups = Array.from(rows.values())
    .map(({ duties, ...entry }) => ({ ...entry, averageLoad: entry.people > 0 ? duties / entry.people : 0 }))
    .sort((a, b) => b.people - a.people || a.name.localeCompare(b.name));

  return { groupBy, groups, scope, within, across, singleOwner, load, typicalLoad, heavyFrom, lightUpTo, heavy, light };
}

/** Made-up sample for a department review: one Customer Operations department, three teams. */
const person = (
  id: string,
  name: string,
  title: string,
  team: string,
  subTeam: string,
  location: string,
  manager: string,
  salary: number,
  responsibilities: string[],
): Employee => ({
  id,
  name,
  title,
  department: "Customer Operations",
  org: "acquirer",
  salary,
  responsibilities,
  team,
  ...(subTeam ? { subTeam } : {}),
  location,
  manager,
});

export const departmentSeed: Employee[] = [
  person("d1", "Hannah Brandt", "Support Team Lead", "Support", "Tier 2", "Leeds", "Grace Adeyemi", 72000, [
    "Escalation handling",
    "Weekend on-call cover",
    "Support rota planning",
    "Customer feedback reporting",
  ]),
  person("d2", "Ivo Petrov", "Support Specialist", "Support", "Tier 1", "Leeds", "Hannah Brandt", 42000, [
    "Ticket triage",
    "Weekend on-call cover",
    "Knowledge base updates",
  ]),
  person("d3", "Mei Tanaka", "Support Specialist", "Support", "Tier 1", "Austin", "Hannah Brandt", 44000, [
    "Ticket triage",
    "Weekend on-call cover",
    "Refund requests",
  ]),
  person("d4", "Carlos Mendes", "Senior Support Specialist", "Support", "Tier 2", "Austin", "Hannah Brandt", 54000, [
    "Escalation handling",
    "Knowledge base updates",
    "Customer feedback reporting",
  ]),
  person("d5", "Aisha Rahman", "Support Analyst", "Support", "Tier 2", "Leeds", "Hannah Brandt", 50000, [
    "Customer feedback reporting",
    "Support tooling admin",
  ]),
  person("d6", "Omar Haddad", "Billing Team Lead", "Billing", "", "Leeds", "Grace Adeyemi", 68000, [
    "Invoice disputes",
    "Refund requests",
    "Billing system admin",
    "Month-end revenue checks",
    "Dunning process",
    "Customer feedback reporting",
  ]),
  person("d7", "Nora Lindqvist", "Billing Specialist", "Billing", "", "Leeds", "Omar Haddad", 46000, [
    "Invoice disputes",
    "Refund requests",
  ]),
  person("d8", "Dev Malhotra", "Billing Specialist", "Billing", "", "Austin", "Omar Haddad", 46000, [
    "Invoice disputes",
    "Dunning process",
  ]),
  person("d9", "Tess Okafor", "Billing Analyst", "Billing", "", "Austin", "Omar Haddad", 52000, [
    "Month-end revenue checks",
  ]),
  person("d10", "Lucia Ferrant", "Onboarding Team Lead", "Onboarding", "", "Leeds", "Grace Adeyemi", 66000, [
    "Customer kickoff calls",
    "Onboarding playbook",
    "Account setup",
  ]),
  person("d11", "Ben Carver", "Onboarding Specialist", "Onboarding", "", "Austin", "Lucia Ferrant", 48000, [
    "Customer kickoff calls",
    "Account setup",
    "Knowledge base updates",
  ]),
  person("d12", "Yara Soliman", "Onboarding Specialist", "Onboarding", "", "Leeds", "Lucia Ferrant", 45000, [
    "Account setup",
    "Training webinars",
  ]),
];
