import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";

import {
  ORG_LABEL,
  formatCurrency,
  findOverlaps,
  loadEmployees,
  normalize,
  parseResponsibilities,
  saveEmployees,
  seedEmployees,
  type Employee,
  type Org,
} from "@/lib/ma-tracker";

const title = "Merger Role Overlap Tracker";
const description =
  "Map employees, responsibilities and salaries across two merging organizations, then surface duplicated roles and the redundant payroll they represent.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${title} | Integration Planning` },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const emptyForm = {
  name: "",
  title: "",
  department: "",
  org: "acquirer" as Org,
  salary: "",
  responsibilities: "",
};

function Index() {
  const [employees, setEmployees] = useState<Employee[]>(seedEmployees);
  const [hydrated, setHydrated] = useState(false);
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    setEmployees(loadEmployees());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveEmployees(employees);
  }, [employees, hydrated]);

  const overlaps = useMemo(() => findOverlaps(employees), [employees]);

  const totals = useMemo(() => {
    const payroll = employees.reduce((sum, e) => sum + e.salary, 0);
    const redundant = overlaps.reduce((sum, o) => sum + o.redundantCost, 0);
    const duplicatedPeople = new Set(
      overlaps.flatMap((o) => o.employees.map((e) => e.id)),
    ).size;
    const responsibilityCount = new Set(
      employees.flatMap((e) => e.responsibilities.map(normalize)),
    ).size;
    return { payroll, redundant, duplicatedPeople, responsibilityCount };
  }, [employees, overlaps]);

  const addEmployee = () => {
    const responsibilities = parseResponsibilities(form.responsibilities);
    if (!form.name.trim() || responsibilities.length === 0) {
      toast.error("Add a name and at least one responsibility.");
      return;
    }
    const employee: Employee = {
      id: crypto.randomUUID(),
      name: form.name.trim(),
      title: form.title.trim() || "Unspecified role",
      department: form.department.trim() || "Unassigned",
      org: form.org,
      salary: Math.max(0, Number(form.salary.replace(/[^0-9.]/g, "")) || 0),
      responsibilities,
    };
    setEmployees((prev) => [employee, ...prev]);
    setForm({ ...emptyForm, org: form.org });
    toast.success(`${employee.name} added to the ${ORG_LABEL[employee.org]} org.`);
  };

  const duplicatedKeys = useMemo(
    () => new Set(overlaps.map((o) => normalize(o.responsibility))),
    [overlaps],
  );

  return (
    <div className="min-h-screen bg-background">
      <Toaster position="top-right" />

      <header className="brief-gradient text-surface-foreground">
        <div className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-surface-foreground/70">
            M&amp;A Integration Toolkit
          </p>
          <h1 className="mt-4 max-w-2xl text-4xl font-semibold leading-tight sm:text-5xl">
            Merger role overlap tracker
          </h1>
          <p className="mt-4 max-w-2xl text-base text-surface-foreground/80">
            {description}
          </p>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={<Users className="size-4" />}
              label="Headcount"
              value={String(employees.length)}
              hint={`${employees.filter((e) => e.org === "acquirer").length} acquirer · ${employees.filter((e) => e.org === "target").length} target`}
            />
            <StatCard
              icon={<Wallet className="size-4" />}
              label="Combined payroll"
              value={formatCurrency(totals.payroll)}
              hint="Annual base salaries"
            />
            <StatCard
              icon={<Layers className="size-4" />}
              label="Duplicated duties"
              value={String(overlaps.length)}
              hint={`of ${totals.responsibilityCount} tracked responsibilities`}
            />
            <StatCard
              icon={<AlertTriangle className="size-4" />}
              label="Redundant spend"
              value={formatCurrency(totals.redundant)}
              hint={`${totals.duplicatedPeople} people affected`}
              highlight
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-6 py-12">
        <section className="panel p-6">
          <h2 className="text-lg font-semibold">Add an employee</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Separate responsibilities with commas — matching duties across either org are
            flagged automatically.
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Field label="Full name">
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Jordan Blake"
              />
            </Field>
            <Field label="Job title">
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Director of Operations"
              />
            </Field>
            <Field label="Department">
              <Input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="Operations"
              />
            </Field>
            <Field label="Organization">
              <Select
                value={form.org}
                onValueChange={(value) => setForm({ ...form, org: value as Org })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="acquirer">Acquirer</SelectItem>
                  <SelectItem value="target">Target</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Annual salary (USD)">
              <Input
                inputMode="numeric"
                value={form.salary}
                onChange={(e) => setForm({ ...form, salary: e.target.value })}
                placeholder="165000"
              />
            </Field>
            <Field label="Responsibilities">
              <Textarea
                rows={2}
                value={form.responsibilities}
                onChange={(e) => setForm({ ...form, responsibilities: e.target.value })}
                placeholder="Vendor management, Logistics planning"
              />
            </Field>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={addEmployee}>
              <Plus className="size-4" /> Add employee
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setEmployees(seedEmployees);
                toast.info("Reset to the sample merger dataset.");
              }}
            >
              <RotateCcw className="size-4" /> Load sample data
            </Button>
          </div>
        </section>

        <section>
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Duplicated responsibilities</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Redundant spend allocates each owner&apos;s salary across their duties and
                counts every owner beyond the first as avoidable cost.
              </p>
            </div>
          </div>

          {overlaps.length === 0 ? (
            <div className="panel mt-5 p-8 text-center text-sm text-muted-foreground">
              No duplicated responsibilities detected yet.
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {overlaps.map((overlap) => (
                <article key={overlap.responsibility} className="panel p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">{overlap.responsibility}</h3>
                      <Badge variant="secondary">{overlap.employees.length} owners</Badge>
                      {overlap.crossOrg && (
                        <Badge className="bg-warning text-warning-foreground hover:bg-warning">
                          <ArrowLeftRight className="mr-1 size-3" /> Cross-entity
                        </Badge>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="numeric text-lg font-semibold text-destructive">
                        {formatCurrency(overlap.redundantCost)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        redundant of {formatCurrency(overlap.totalSalary)} salary exposure
                      </p>
                    </div>
                  </div>

                  <Progress
                    className="mt-4 h-1.5"
                    value={
                      overlap.totalSalary > 0
                        ? (overlap.redundantCost / overlap.totalSalary) * 100
                        : 0
                    }
                  />

                  <Separator className="my-4" />

                  <ul className="grid gap-3 sm:grid-cols-2">
                    {overlap.employees.map((person) => (
                      <li
                        key={person.id}
                        className="flex items-start justify-between gap-3 rounded-md bg-muted/60 px-3 py-2"
                      >
                        <div>
                          <p className="text-sm font-medium">{person.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {person.title} · {person.department}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="numeric text-sm">{formatCurrency(person.salary)}</p>
                          <p className="text-xs text-muted-foreground">
                            {ORG_LABEL[person.org]}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold">Combined roster</h2>
          <div className="panel mt-5 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Org</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Responsibilities</TableHead>
                  <TableHead className="text-right">Salary</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((person) => (
                  <TableRow key={person.id}>
                    <TableCell>
                      <p className="font-medium">{person.name}</p>
                      <p className="text-xs text-muted-foreground">{person.title}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={person.org === "acquirer" ? "default" : "outline"}>
                        <Building2 className="mr-1 size-3" />
                        {ORG_LABEL[person.org]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {person.department}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {person.responsibilities.map((responsibility) => {
                          const duplicated = duplicatedKeys.has(normalize(responsibility));
                          return (
                            <span
                              key={responsibility}
                              className={
                                duplicated
                                  ? "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
                                  : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                              }
                            >
                              {responsibility}
                            </span>
                          );
                        })}
                      </div>
                    </TableCell>
                    <TableCell className="numeric text-right text-sm">
                      {formatCurrency(person.salary)}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${person.name}`}
                        onClick={() =>
                          setEmployees((prev) => prev.filter((e) => e.id !== person.id))
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {employees.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      Roster is empty — add employees above.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
  highlight,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={
        highlight
          ? "rounded-lg border border-warning/40 bg-warning/15 p-4"
          : "rounded-lg border border-surface-foreground/15 bg-surface-foreground/5 p-4"
      }
    >
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-surface-foreground/70">
        {icon}
        {label}
      </div>
      <p className="numeric mt-3 text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-surface-foreground/65">{hint}</p>
    </div>
  );
}
