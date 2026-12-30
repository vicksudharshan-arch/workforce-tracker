import { useState } from "react";
import { AlertTriangle, Building2, ChevronDown, Download, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { GROUP_LABEL, groupValue, teamOf, type DepartmentInsights } from "@/lib/department";
import { downloadTemplate } from "@/lib/exports";
import { ORG_LABEL, parseResponsibilities, type Employee, type Org } from "@/lib/ma-tracker";
import { formatMoney, type AnalysisMode, type Currency } from "@/lib/simulation";

import { GroupBar, type DepartmentView } from "./DepartmentInsights";
import { ImportPanel } from "./ImportPanel";

const PAGE = 100;

const emptyForm = {
  name: "",
  title: "",
  department: "",
  org: "acquirer" as Org,
  salary: "",
  responsibilities: "",
  team: "",
  subTeam: "",
  location: "",
  manager: "",
};

function TemplateMenu({ label, mode }: { label: string; mode: AnalysisMode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <Download className="size-4" /> {label} <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => void downloadTemplate("blank", "csv", mode)}>
          Blank template (CSV)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void downloadTemplate("blank", "xlsx", mode)}>
          Blank template (XLSX)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void downloadTemplate("sample", "csv", mode)}>
          Sample file (CSV)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void downloadTemplate("sample", "xlsx", mode)}>
          Sample file (XLSX)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DataStep({
  mode,
  department,
  employees,
  currency,
  isDuplicated,
  onImport,
  onAdd,
  onRemove,
  onLoadSample,
}: {
  mode: AnalysisMode;
  /** Present for a department / team review once there is data. */
  department?: { insights: DepartmentInsights; view: DepartmentView; onView: (view: DepartmentView) => void };
  employees: Employee[];
  currency: Currency;
  isDuplicated: (responsibility: string) => boolean;
  onImport: (employees: Employee[], replace: boolean) => void;
  onAdd: (employee: Employee) => void;
  onRemove: (id: string) => void;
  onLoadSample: () => void;
}) {
  const [showImport, setShowImport] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  // Long rosters are shown a page at a time so the page stays fast.
  const [shown, setShown] = useState(PAGE);
  const empty = employees.length === 0;
  const isDepartment = mode === "department";
  const insights = department?.insights;
  const only = department?.view.only ?? null;
  const roster =
    insights && only ? employees.filter((e) => groupValue(e, insights.groupBy) === only) : employees;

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
      ...(isDepartment && form.team.trim() ? { team: form.team.trim() } : {}),
      ...(isDepartment && form.subTeam.trim() ? { subTeam: form.subTeam.trim() } : {}),
      ...(isDepartment && form.location.trim() ? { location: form.location.trim() } : {}),
      ...(isDepartment && form.manager.trim() ? { manager: form.manager.trim() } : {}),
    };
    onAdd(employee);
    setForm({ ...emptyForm, org: form.org, department: isDepartment ? form.department : "", team: form.team });
    toast.success(
      isDepartment ? `${employee.name} added.` : `${employee.name} added to the ${ORG_LABEL[employee.org]} org.`,
    );
  };

  return (
    <div className="space-y-8">
      {empty && !showImport ? (
        <section className="panel px-6 py-12 text-center">
          <h2 className="text-xl font-semibold">Start with your own data</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
            {isDepartment
              ? "Import one employee list for the department, with a team for each person, or explore with a sample department. Everything stays in your browser."
              : "Import an employee list from each organization, or explore with a sample merger. Everything stays in your browser."}
          </p>
          <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button onClick={() => setShowImport(true)}>
              <Upload className="size-4" /> Import your data
            </Button>
            <Button variant="secondary" onClick={onLoadSample}>
              <Sparkles className="size-4" /> Load sample scenario
            </Button>
            <TemplateMenu label="Download template" mode={mode} />
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap gap-3">
          {!showImport && (
            <Button onClick={() => setShowImport(true)}>
              <Upload className="size-4" /> Import data
            </Button>
          )}
          <Button variant="secondary" onClick={onLoadSample}>
            <Sparkles className="size-4" /> Load sample scenario
          </Button>
          <TemplateMenu label="Download template" mode={mode} />
        </div>
      )}

      {showImport && (
        <ImportPanel
          mode={mode}
          existingCount={employees.length}
          currency={currency}
          onImport={(list, replace) => {
            onImport(list, replace);
            setShowImport(false);
          }}
          onClose={() => setShowImport(false)}
        />
      )}

      <section className="panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Add an employee by hand</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isDepartment
                ? "Separate responsibilities with commas. Duties that more than one person covers are flagged automatically."
                : "Separate responsibilities with commas. Matching duties across either org are flagged automatically."}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowForm((v) => !v)} aria-expanded={showForm}>
            {showForm ? "Hide form" : "Show form"}
          </Button>
        </div>

        {showForm && (
          <>
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <Field label="Full name" id="f-name">
                <Input
                  id="f-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Jordan Blake"
                />
              </Field>
              <Field label="Job title" id="f-title">
                <Input
                  id="f-title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Director of Operations"
                />
              </Field>
              <Field label="Department" id="f-dept">
                <Input
                  id="f-dept"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="Operations"
                />
              </Field>
              {isDepartment ? (
                <>
                  <Field label="Team" id="f-team">
                    <Input
                      id="f-team"
                      value={form.team}
                      onChange={(e) => setForm({ ...form, team: e.target.value })}
                      placeholder="Support"
                    />
                  </Field>
                  <Field label="Sub-team (optional)" id="f-subteam">
                    <Input
                      id="f-subteam"
                      value={form.subTeam}
                      onChange={(e) => setForm({ ...form, subTeam: e.target.value })}
                      placeholder="Tier 2"
                    />
                  </Field>
                  <Field label="Location (optional)" id="f-location">
                    <Input
                      id="f-location"
                      value={form.location}
                      onChange={(e) => setForm({ ...form, location: e.target.value })}
                      placeholder="Leeds"
                    />
                  </Field>
                  <Field label="Manager (optional)" id="f-manager">
                    <Input
                      id="f-manager"
                      value={form.manager}
                      onChange={(e) => setForm({ ...form, manager: e.target.value })}
                      placeholder="Sam Rivera"
                    />
                  </Field>
                </>
              ) : (
                <Field label="Organization" id="f-org">
                  <Select value={form.org} onValueChange={(value) => setForm({ ...form, org: value as Org })}>
                    <SelectTrigger id="f-org">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="acquirer">Acquirer</SelectItem>
                      <SelectItem value="target">Target</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Field label={`Annual salary (${currency})`} id="f-salary">
                <Input
                  id="f-salary"
                  inputMode="numeric"
                  value={form.salary}
                  onChange={(e) => setForm({ ...form, salary: e.target.value })}
                  placeholder="165000"
                />
              </Field>
              <Field label="Responsibilities" id="f-resp">
                <Textarea
                  id="f-resp"
                  rows={2}
                  value={form.responsibilities}
                  onChange={(e) => setForm({ ...form, responsibilities: e.target.value })}
                  placeholder="Vendor management, Logistics planning"
                />
              </Field>
            </div>
            <Button className="mt-6" onClick={addEmployee}>
              <Plus className="size-4" /> Add employee
            </Button>
          </>
        )}
      </section>

      {!empty && (
        <section className="space-y-5" aria-label="Roster">
          {department && (
            <GroupBar insights={department.insights} view={department.view} onView={department.onView} />
          )}
          <h2 className="text-lg font-semibold">{isDepartment ? "Team roster" : "Combined roster"}</h2>
          <div className="panel overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  {isDepartment ? (
                    <>
                      <TableHead>Team</TableHead>
                      <TableHead>Location / manager</TableHead>
                    </>
                  ) : (
                    <>
                      <TableHead>Org</TableHead>
                      <TableHead>Department</TableHead>
                    </>
                  )}
                  <TableHead>Responsibilities</TableHead>
                  <TableHead className="text-right">Salary</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {roster.slice(0, shown).map((person) => (
                  <TableRow key={person.id}>
                    <TableCell>
                      <p className="whitespace-nowrap font-medium">{person.name}</p>
                      <p className="text-xs text-muted-foreground">{person.title}</p>
                      {person.flags?.map((flag) => (
                        <p key={flag} className="mt-1 flex items-center gap-1 text-xs text-warning-foreground">
                          <AlertTriangle className="size-3 shrink-0" /> {flag}
                        </p>
                      ))}
                    </TableCell>
                    {isDepartment ? (
                      <>
                        <TableCell className="text-sm">
                          <p className="whitespace-nowrap">{teamOf(person)}</p>
                          {person.subTeam && (
                            <p className="text-xs text-muted-foreground">{person.subTeam}</p>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          <p className="whitespace-nowrap">{person.location ?? "—"}</p>
                          {person.manager && <p className="whitespace-nowrap text-xs">{person.manager}</p>}
                        </TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell>
                          <Badge variant={person.org === "acquirer" ? "default" : "outline"}>
                            <Building2 className="mr-1 size-3" />
                            {ORG_LABEL[person.org]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{person.department}</TableCell>
                      </>
                    )}
                    <TableCell className="min-w-56">
                      <div className="flex flex-wrap gap-1.5">
                        {person.responsibilities.map((responsibility) => (
                          <span
                            key={responsibility}
                            className={
                              isDuplicated(responsibility)
                                ? "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
                                : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                            }
                          >
                            {responsibility}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="numeric text-right text-sm">
                      {formatMoney(person.salary, currency)}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${person.name}`}
                        onClick={() => onRemove(person.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {(roster.length > PAGE || roster.length !== employees.length) && (
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                Showing {Math.min(shown, roster.length).toLocaleString("en-US")} of{" "}
                {roster.length.toLocaleString("en-US")} employees
                {insights && only ? ` in ${only} (${GROUP_LABEL[insights.groupBy].one.toLowerCase()})` : ""}. Totals
                above include everyone.
              </p>
              {shown < roster.length && (
                <Button variant="outline" size="sm" onClick={() => setShown((n) => n + PAGE)}>
                  Show {PAGE} more
                </Button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
