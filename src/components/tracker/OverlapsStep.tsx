import { useState } from "react";
import { ArrowLeftRight, CheckCircle2, RotateCcw, Sparkles } from "lucide-react";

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
import { ORG_LABEL } from "@/lib/ma-tracker";
import {
  formatMoney,
  type CostMethod,
  type Currency,
  type RoleStatus,
  type Scenario,
  type SimResult,
} from "@/lib/simulation";

const PAGE = 25;

export function OverlapsStep({
  scenario,
  sim,
  currency,
  method,
  onKeeper,
  onStatus,
  onReset,
  children,
}: {
  scenario: Scenario;
  sim: SimResult;
  currency: Currency;
  method: CostMethod;
  onKeeper: (key: string, employeeId: string | null) => void;
  onStatus: (employeeId: string, status: RoleStatus | null) => void;
  onReset: () => void;
  children?: React.ReactNode;
}) {
  // Long lists are shown a page at a time so the page stays fast.
  const [shown, setShown] = useState(PAGE);
  const hasDecisions =
    Object.keys(scenario.keepers).length > 0 || Object.keys(scenario.roleStatus).length > 0;

  return (
    <div className="space-y-8">
      {children}

      <section>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Duplicated responsibilities</h2>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              Try a what-if: choose who keeps each duty, or change a role's status.{" "}
              <span className="font-medium text-foreground">Consolidated</span> means the person stays
              on payroll but hands over their duplicated duties.{" "}
              <span className="font-medium text-foreground">Removed</span> means the role is eliminated
              and its salary leaves payroll. Totals update instantly.
            </p>
          </div>
          {hasDecisions && (
            <Button variant="outline" size="sm" onClick={onReset} className="shrink-0">
              <RotateCcw className="size-4" /> Reset decisions
            </Button>
          )}
        </div>

        {sim.overlaps.length === 0 ? (
          <div className="panel mt-5 p-8 text-center text-sm text-muted-foreground">
            {scenario.employees.length === 0
              ? "Add data in step 1 to see duplicated responsibilities."
              : "No duplicated responsibilities detected yet."}
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {sim.overlaps.slice(0, shown).map((overlap) => (
              <article key={overlap.key} className="panel p-5" aria-label={overlap.responsibility}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">{overlap.responsibility}</h3>
                      <Badge variant="secondary">{overlap.owners.length} owners</Badge>
                      {overlap.crossOrg && (
                        <Badge className="bg-warning text-warning-foreground hover:bg-warning">
                          <ArrowLeftRight className="mr-1 size-3" /> Cross-entity
                        </Badge>
                      )}
                      {overlap.aiMatched && (
                        <Badge className="bg-accent text-accent-foreground hover:bg-accent">
                          <Sparkles className="mr-1 size-3" /> AI match
                        </Badge>
                      )}
                      {overlap.resolved && (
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
                    <p className="numeric text-lg font-semibold text-destructive">
                      {formatMoney(overlap.redundantCost, currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {method === "split" ? "redundant" : "removed"} of{" "}
                      {formatMoney(overlap.totalSalary, currency)} salary exposure
                    </p>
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

                <Separator className="my-4" />

                <ul className="grid gap-3 lg:grid-cols-2">
                  {overlap.owners.map((person) => {
                    const status = scenario.roleStatus[person.id];
                    const isKeeper = !overlap.resolved && overlap.keeperId === person.id;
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
                            <p className="text-xs text-muted-foreground">{ORG_LABEL[person.org]}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant={isKeeper && overlap.keeperChosen ? "default" : "outline"}
                            disabled={!!status}
                            aria-pressed={isKeeper && overlap.keeperChosen}
                            aria-label={`${person.name} keeps ${overlap.responsibility}`}
                            onClick={() =>
                              onKeeper(overlap.key, isKeeper && overlap.keeperChosen ? null : person.id)
                            }
                          >
                            {isKeeper && overlap.keeperChosen
                              ? "Keeps it"
                              : isKeeper
                                ? "Keeps it (suggested)"
                                : "Keep here"}
                          </Button>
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
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
            {sim.overlaps.length > PAGE && (
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                <p className="text-sm text-muted-foreground">
                  Showing {Math.min(shown, sim.overlaps.length).toLocaleString("en-US")} of{" "}
                  {sim.overlaps.length.toLocaleString("en-US")} duplicated responsibilities, largest
                  cost first. Totals and exports include all of them.
                </p>
                {shown < sim.overlaps.length && (
                  <Button variant="outline" size="sm" onClick={() => setShown((n) => n + PAGE)}>
                    Show {PAGE} more
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
