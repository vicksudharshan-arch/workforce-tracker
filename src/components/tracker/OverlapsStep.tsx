import { useState } from "react";
import { ArrowLeftRight, CheckCircle2, Handshake, Merge, RotateCcw, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { GROUP_LABEL, groupValue, type DepartmentInsights } from "@/lib/department";
import { ORG_LABEL } from "@/lib/ma-tracker";
import {
  formatMoney,
  type CostMethod,
  type Currency,
  type RoleStatus,
  type Scenario,
  type SimResult,
} from "@/lib/simulation";

import { GroupBar, GroupBreakdown, KeyPersonRisk, Workload, type DepartmentView } from "./DepartmentInsights";

const PAGE = 25;

/** Present for a department / team review; a merger review leaves it out. */
export type DepartmentProps = {
  insights: DepartmentInsights;
  view: DepartmentView;
  onView: (view: DepartmentView) => void;
  onShared: (key: string, value: boolean) => void;
  onMerged: (key: string, value: boolean) => void;
};

export function OverlapsStep({
  scenario,
  sim,
  currency,
  method,
  onKeeper,
  onStatus,
  onReset,
  department,
  children,
}: {
  scenario: Scenario;
  sim: SimResult;
  currency: Currency;
  method: CostMethod;
  onKeeper: (key: string, employeeId: string | null) => void;
  onStatus: (employeeId: string, status: RoleStatus | null) => void;
  onReset: () => void;
  department?: DepartmentProps;
  children?: React.ReactNode;
}) {
  // Long lists are shown a page at a time so the page stays fast.
  const [shown, setShown] = useState(PAGE);
  const hasDecisions =
    Object.keys(scenario.keepers).length > 0 ||
    Object.keys(scenario.roleStatus).length > 0 ||
    Object.keys(scenario.shared ?? {}).length > 0 ||
    Object.keys(scenario.merged ?? {}).length > 0;

  const insights = department?.insights;
  const view = department?.view;
  const groupLabel = insights ? GROUP_LABEL[insights.groupBy] : null;
  const list =
    insights && view
      ? sim.overlaps.filter((overlap) => {
          const groups = insights.scope.get(overlap.key) ?? [];
          if (view.only && !groups.includes(view.only)) return false;
          if (view.scope === "within") return groups.length === 1;
          if (view.scope === "across") return groups.length > 1;
          return true;
        })
      : sim.overlaps;
  const filtered = list.length !== sim.overlaps.length;

  return (
    <div className="space-y-8">
      {children}

      {department && insights && view && scenario.employees.length > 0 && (
        <>
          <GroupBar insights={insights} view={view} onView={department.onView} withScope />
          <GroupBreakdown insights={insights} view={view} currency={currency} onView={department.onView} />
        </>
      )}

      <section aria-label="Duplicated responsibilities">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Duplicated responsibilities</h2>
            {department ? (
              <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                More than one person covers each of these. Choose who should own a duty and{" "}
                <span className="font-medium text-foreground">consolidate</span> it with them, or mark
                it as <span className="font-medium text-foreground">shared coverage</span> when the
                overlap is intentional (shift, holiday or backup cover) so it isn't counted. Costs are
                estimates of duplicated effort, not savings targets: nobody's role is removed here.
              </p>
            ) : (
              <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                Try a what-if: choose who keeps each duty, or change a role's status.{" "}
                <span className="font-medium text-foreground">Consolidated</span> means the person
                stays on payroll but hands over their duplicated duties.{" "}
                <span className="font-medium text-foreground">Removed</span> means the role is
                eliminated and its salary leaves payroll. Totals update instantly.
              </p>
            )}
          </div>
          {hasDecisions && (
            <Button variant="outline" size="sm" onClick={onReset} className="shrink-0">
              <RotateCcw className="size-4" /> Reset decisions
            </Button>
          )}
        </div>

        {list.length === 0 ? (
          <div className="panel mt-5 p-8 text-center text-sm text-muted-foreground">
            {scenario.employees.length === 0
              ? "Add data in step 1 to see duplicated responsibilities."
              : filtered
                ? "No duplicated responsibilities match this filter."
                : "No duplicated responsibilities detected yet."}
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {list.slice(0, shown).map((overlap) => {
              const groups = insights?.scope.get(overlap.key) ?? [];
              const keeperName = overlap.owners.find((p) => p.id === overlap.keeperId)?.name ?? "";
              return (
              <article key={overlap.key} className="panel p-5" aria-label={overlap.responsibility}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">{overlap.responsibility}</h3>
                      <Badge variant="secondary">{overlap.owners.length} owners</Badge>
                      {!department && overlap.crossOrg && (
                        <Badge className="bg-warning text-warning-foreground hover:bg-warning">
                          <ArrowLeftRight className="mr-1 size-3" /> Cross-entity
                        </Badge>
                      )}
                      {groupLabel &&
                        (groups.length > 1 ? (
                          <Badge className="bg-warning text-warning-foreground hover:bg-warning">
                            <ArrowLeftRight className="mr-1 size-3" /> Across {groups.length}{" "}
                            {groupLabel.many.toLowerCase()}
                          </Badge>
                        ) : (
                          <Badge variant="outline">Within {groups[0] ?? groupLabel.one.toLowerCase()}</Badge>
                        ))}
                      {overlap.shared && (
                        <Badge className="bg-success text-success-foreground hover:bg-success">
                          <Handshake className="mr-1 size-3" /> Shared coverage
                        </Badge>
                      )}
                      {overlap.merged && (
                        <Badge className="bg-success text-success-foreground hover:bg-success">
                          <CheckCircle2 className="mr-1 size-3" /> Consolidated
                        </Badge>
                      )}
                      {overlap.aiMatched && (
                        <Badge className="bg-accent text-accent-foreground hover:bg-accent">
                          <Sparkles className="mr-1 size-3" /> AI match
                        </Badge>
                      )}
                      {overlap.resolved && !overlap.merged && (
                        <Badge className="bg-success text-success-foreground hover:bg-success">
                          <CheckCircle2 className="mr-1 size-3" /> Resolved
                        </Badge>
                      )}
                    </div>
                    {overlap.aiMatched && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Worded as: {overlap.phrases.join(" · ")}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <p
                      className={`numeric text-lg font-semibold ${department ? "text-foreground" : "text-destructive"}`}
                    >
                      {formatMoney(overlap.redundantCost, currency)}
                    </p>
                    {department ? (
                      <p className="text-xs text-muted-foreground">
                        estimated duplicated cost, of {formatMoney(overlap.totalSalary, currency)} combined
                        salary
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {method === "split" ? "redundant" : "removed"} of{" "}
                        {formatMoney(overlap.totalSalary, currency)} salary exposure
                      </p>
                    )}
                  </div>
                </div>

                <Progress
                  className="mt-4 h-1.5"
                  value={
                    overlap.totalSalary > 0
                      ? Math.min(100, (overlap.redundantCost / overlap.totalSalary) * 100)
                      : 0
                  }
                />

                {department && (
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                    <Button
                      size="sm"
                      variant={overlap.merged ? "default" : "outline"}
                      aria-pressed={overlap.merged}
                      disabled={overlap.shared}
                      aria-label={`Consolidate ${overlap.responsibility} with one owner`}
                      onClick={() => department.onMerged(overlap.key, !overlap.merged)}
                    >
                      <Merge className="size-4" />
                      {overlap.merged ? `Consolidated with ${keeperName}` : "Consolidate with one owner"}
                    </Button>
                    <Button
                      size="sm"
                      variant={overlap.shared ? "default" : "outline"}
                      aria-pressed={overlap.shared}
                      aria-label={`Mark ${overlap.responsibility} as intentional shared coverage`}
                      onClick={() => department.onShared(overlap.key, !overlap.shared)}
                    >
                      <Handshake className="size-4" />
                      {overlap.shared ? "Intentional shared coverage" : "Mark as shared coverage"}
                    </Button>
                  </div>
                )}

                <Separator className="my-4" />

                <ul className="grid gap-3 lg:grid-cols-2">
                  {overlap.owners.map((person) => {
                    const status = scenario.roleStatus[person.id];
                    const isKeeper =
                      (!overlap.resolved || overlap.merged) && !overlap.shared && overlap.keeperId === person.id;
                    return (
                      <li
                        key={person.id}
                        className={`rounded-md px-3 py-3 ${status ? "bg-muted/30 opacity-80" : "bg-muted/60"}`}
                      >
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                          <div className="min-w-0">
                            <p className={`truncate text-sm font-medium ${status === "removed" ? "line-through" : ""}`}>
                              {person.name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {person.title} · {person.department}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="numeric text-sm">{formatMoney(person.salary, currency)}</p>
                            <p className="text-xs text-muted-foreground">
                              {insights ? groupValue(person, insights.groupBy) : ORG_LABEL[person.org]}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant={isKeeper && overlap.keeperChosen ? "default" : "outline"}
                            disabled={!!status || overlap.shared}
                            aria-pressed={isKeeper && overlap.keeperChosen}
                            aria-label={`${person.name} ${department ? "owns" : "keeps"} ${overlap.responsibility}`}
                            onClick={() =>
                              onKeeper(overlap.key, isKeeper && overlap.keeperChosen ? null : person.id)
                            }
                          >
                            {department
                              ? isKeeper && overlap.keeperChosen
                                ? "Owner"
                                : isKeeper
                                  ? "Owner (suggested)"
                                  : "Make owner"
                              : isKeeper && overlap.keeperChosen
                                ? "Keeps it"
                                : isKeeper
                                  ? "Keeps it (suggested)"
                                  : "Keep here"}
                          </Button>
                          {!department && (
                          <Select
                            value={status ?? "active"}
                            onValueChange={(value) =>
                              onStatus(person.id, value === "active" ? null : (value as RoleStatus))
                            }
                          >
                            <SelectTrigger
                              className="h-8 w-36 bg-card text-xs"
                              aria-label={`Role status for ${person.name}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="active">Active</SelectItem>
                              <SelectItem value="consolidated">Consolidated</SelectItem>
                              <SelectItem value="removed">Removed</SelectItem>
                            </SelectContent>
                          </Select>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </article>
              );
            })}
            {(list.length > PAGE || filtered) && (
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                <p className="text-sm text-muted-foreground">
                  Showing {Math.min(shown, list.length).toLocaleString("en-US")} of{" "}
                  {list.length.toLocaleString("en-US")} duplicated responsibilities
                  {filtered ? ` that match the filter (${sim.overlaps.length.toLocaleString("en-US")} in total)` : ""},
                  largest cost first. Totals and exports include all of them.
                </p>
                {shown < list.length && (
                  <Button variant="outline" size="sm" onClick={() => setShown((n) => n + PAGE)}>
                    Show {PAGE} more
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {department && insights && view && scenario.employees.length > 0 && (
        <>
          <KeyPersonRisk insights={insights} view={view} />
          <Workload insights={insights} view={view} />
        </>
      )}
    </div>
  );
}
