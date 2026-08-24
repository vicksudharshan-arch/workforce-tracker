export type Org = "acquirer" | "target";

export type Employee = {
  id: string;
  name: string;
  title: string;
  department: string;
  org: Org;
  salary: number;
  responsibilities: string[];
};

export type Overlap = {
  responsibility: string;
  employees: Employee[];
  totalSalary: number;
  /** Estimated redundant spend: salary weight of all but the most senior/cheapest keeper. */
  redundantCost: number;
  crossOrg: boolean;
};

export const ORG_LABEL: Record<Org, string> = {
  acquirer: "Acquirer",
  target: "Target",
};

export const normalize = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.,;]+$/, "");

export const parseResponsibilities = (raw: string) =>
  Array.from(
    new Set(
      raw
        .split(/[,\n;]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);

/**
 * Groups employees by normalized responsibility. Any responsibility owned by
 * two or more people is flagged as duplicated. Redundant cost allocates each
 * duplicated owner's salary across the responsibilities they own, then counts
 * every owner beyond the first as avoidable spend.
 */
export function findOverlaps(employees: Employee[]): Overlap[] {
  const groups = new Map<string, { label: string; people: Employee[] }>();

  for (const employee of employees) {
    for (const responsibility of employee.responsibilities) {
      const key = normalize(responsibility);
      if (!key) continue;
      const group = groups.get(key) ?? { label: responsibility.trim(), people: [] };
      group.people.push(employee);
      groups.set(key, group);
    }
  }

  const overlaps: Overlap[] = [];

  for (const { label, people } of groups.values()) {
    if (people.length < 2) continue;

    const perPersonCost = people.map((person) => ({
      person,
      cost: person.salary / Math.max(1, person.responsibilities.length),
    }));
    const sorted = [...perPersonCost].sort((a, b) => a.cost - b.cost);
    const redundantCost = sorted.slice(1).reduce((sum, entry) => sum + entry.cost, 0);

    overlaps.push({
      responsibility: label,
      employees: people,
      totalSalary: people.reduce((sum, person) => sum + person.salary, 0),
      redundantCost,
      crossOrg: new Set(people.map((person) => person.org)).size > 1,
    });
  }

  return overlaps.sort((a, b) => b.redundantCost - a.redundantCost);
}

export const seedEmployees: Employee[] = [
  {
    id: "e1",
    name: "Dana Whitfield",
    title: "VP Finance",
    department: "Finance",
    org: "acquirer",
    salary: 245000,
    responsibilities: ["Financial reporting", "Budget planning", "Investor relations"],
  },
  {
    id: "e2",
    name: "Marcus Lee",
    title: "Head of Finance",
    department: "Finance",
    org: "target",
    salary: 198000,
    responsibilities: ["Financial reporting", "Budget planning", "Payroll oversight"],
  },
  {
    id: "e3",
    name: "Priya Raman",
    title: "Director of People",
    department: "HR",
    org: "acquirer",
    salary: 176000,
    responsibilities: ["Recruiting", "Onboarding", "Payroll oversight"],
  },
  {
    id: "e4",
    name: "Tom Alvarez",
    title: "HR Manager",
    department: "HR",
    org: "target",
    salary: 121000,
    responsibilities: ["Recruiting", "Onboarding", "Benefits administration"],
  },
  {
    id: "e5",
    name: "Sofia Nunes",
    title: "Platform Lead",
    department: "Engineering",
    org: "acquirer",
    salary: 212000,
    responsibilities: ["Cloud infrastructure", "Security compliance"],
  },
  {
    id: "e6",
    name: "Ken Ito",
    title: "Infrastructure Lead",
    department: "Engineering",
    org: "target",
    salary: 187000,
    responsibilities: ["Cloud infrastructure", "Release management"],
  },
  {
    id: "e7",
    name: "Rachel Okonjo",
    title: "CMO",
    department: "Marketing",
    org: "acquirer",
    salary: 232000,
    responsibilities: ["Brand strategy", "Demand generation"],
  },
];

const STORAGE_KEY = "ma-org-tracker:v1";

export function loadEmployees(): Employee[] {
  if (typeof window === "undefined") return seedEmployees;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedEmployees;
    const parsed = JSON.parse(raw) as Employee[];
    return Array.isArray(parsed) ? parsed : seedEmployees;
  } catch {
    return seedEmployees;
  }
}

export function saveEmployees(employees: Employee[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(employees));
  } catch {
    /* storage unavailable */
  }
}
