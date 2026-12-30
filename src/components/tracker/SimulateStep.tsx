import { Download, FileText } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DepartmentInsights } from "@/lib/department";
import {
  comparisonRows,
  downloadCsv,
  downloadSummaryPdf,
  keyPersonRows,
  overlapRows,
  workloadRows,
} from "@/lib/exports";
import {
  METHOD_INFO,
  formatMoney,
  type ComparisonRow,
  type CostMethod,
  type Currency,
  type SimResult,
} from "@/lib/simulation";

export function SimulateStep({
  scenarioName,
  sim,
  comparison,
  currency,
  method,
  onMethod,
  insights,
}: {
  scenarioName: string;
  sim: SimResult;
  comparison: ComparisonRow[];
  currency: Currency;
  method: CostMethod;
  onMethod: (method: CostMethod) => void;
  /** Present for a department / team review. */
  insights?: DepartmentInsights;
}) {
  const money = (value: number) => formatMoney(value, currency);
  const empty = sim.headcount === 0;

  const tiles = insights
    ? [
        {
          label: "People",
          value: String(sim.headcount),
          hint: `${insights.groups.length} ${insights.groups.length === 1 ? "group" : "groups"} · payroll ${money(sim.payroll)}`,
        },
        {
          label: "Open overlaps",
          value: String(sim.openOverlaps),
          hint: `of ${sim.overlaps.length} duplicated duties · ${sim.mergedCount} consolidated · ${sim.sharedCount} shared coverage`,
        },
        {
          label: "Estimated duplicated cost",
          value: money(sim.redundant),
          hint: "an estimate of effort still duplicated",
        },
        {
          label: "Single-owner duties",
          value: String(insights.singleOwner.length),
          hint: `key-person risk · ${insights.heavy.length} ${insights.heavy.length === 1 ? "person" : "people"} with a heavy load`,
        },
      ]
    : [
    {
      label: "Headcount",
      value: String(sim.remainingHeadcount),
      hint: `was ${sim.headcount} · ${sim.removedCount} removed · ${sim.consolidatedCount} consolidated`,
    },
    {
      label: "Total payroll",
      value: money(sim.remainingPayroll),
      hint: `was ${money(sim.payroll)}`,
    },
    {
      label: "Open overlaps",
      value: String(sim.openOverlaps),
      hint: `of ${sim.overlaps.length} duplicated duties`,
    },
    {
      label: "Redundant cost",
      value: money(sim.redundant),
      hint: method === "split" ? "still to resolve" : "salary of removed roles",
    },
  ];

  return (
    <div className="space-y-8">
      {insights ? (
        <section className="panel p-6" aria-label="Assumptions">
          <h2 className="text-lg font-semibold">How the estimate works</h2>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Each person's salary is divided evenly across their responsibilities. For a duplicated
            duty, the share of everyone except its owner counts as estimated duplicated cost. A duty
            you consolidate or mark as intentional shared coverage counts as zero. This is a rough
            guide to where effort is doubled up, not a saving: payroll and headcount stay the same.
          </p>
        </section>
      ) : (
      <section className="panel p-6" aria-label="Assumptions">
        <h2 className="text-lg font-semibold">Assumptions</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose how redundant cost is estimated. This applies to every scenario.
        </p>
        <RadioGroup
          value={method}
          onValueChange={(value) => onMethod(value as CostMethod)}
          className="mt-5 grid gap-3 md:grid-cols-2"
        >
          {(Object.keys(METHOD_INFO) as CostMethod[]).map((key) => (
            <label
              key={key}
              htmlFor={`method-${key}`}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${
                method === key ? "border-accent bg-accent/5" : ""
              }`}
            >
              <RadioGroupItem id={`method-${key}`} value={key} className="mt-0.5" />
              <span>
                <Label htmlFor={`method-${key}`} className="cursor-pointer text-sm font-semibold">
                  {METHOD_INFO[key].label}
                </Label>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {METHOD_INFO[key].explanation}
                </span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </section>
      )}

      <section aria-label="Scenario result">
        <h2 className="text-lg font-semibold">Result for "{scenarioName}"</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="panel p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {tile.label}
              </p>
              <p className="numeric mt-2 text-xl font-semibold">{tile.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{tile.hint}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Compare scenarios">
        <h2 className="text-lg font-semibold">Compare scenarios</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {insights
            ? "Compare reassignment plans. Cost freed is the estimated duplicated cost no longer open, compared with the base case. Duplicate a scenario above to try another plan."
            : "Savings are the payroll reduction compared with the base case. Add or duplicate scenarios above to compare more plans."}
        </p>
        <div className="panel mt-5 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Scenario</TableHead>
                <TableHead className="text-right">{insights ? "People" : "Headcount"}</TableHead>
                <TableHead className="text-right">Total payroll</TableHead>
                <TableHead className="text-right">{insights ? "Open overlaps" : "Overlaps"}</TableHead>
                <TableHead className="text-right">{insights ? "Est. duplicated cost" : "Redundant cost"}</TableHead>
                <TableHead className="text-right">{insights ? "Est. cost freed vs base" : "Savings vs base"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {comparison.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap font-medium">
                    {row.name}
                    {row.isBase && (
                      <Badge variant="secondary" className="ml-2">
                        Base case
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="numeric text-right">{row.headcount}</TableCell>
                  <TableCell className="numeric text-right">{money(row.payroll)}</TableCell>
                  <TableCell className="numeric text-right">{row.overlaps}</TableCell>
                  <TableCell className="numeric text-right">{money(row.redundant)}</TableCell>
                  <TableCell
                    className={`numeric text-right ${(insights ? row.costFreed : row.savings) > 0 ? "font-semibold text-success" : ""}`}
                  >
                    {row.isBase ? "—" : money(insights ? row.costFreed : row.savings)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="panel p-6" aria-label="Export results">
        <h2 className="text-lg font-semibold">Export results</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Files are created in your browser and saved straight to your device.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button
            variant="outline"
            disabled={empty}
            onClick={() => downloadCsv(overlapRows(sim, insights), "workforce-tracker-overlaps.csv")}
          >
            <Download className="size-4" /> Overlaps (CSV)
          </Button>
          <Button
            variant="outline"
            disabled={empty}
            onClick={() =>
              downloadCsv(comparisonRows(comparison, insights ? "department" : "merger"), "workforce-tracker-scenario-comparison.csv")
            }
          >
            <Download className="size-4" /> Scenario comparison (CSV)
          </Button>
          {insights && (
            <>
              <Button
                variant="outline"
                disabled={empty}
                onClick={() => downloadCsv(keyPersonRows(insights), "workforce-tracker-single-owner-responsibilities.csv")}
              >
                <Download className="size-4" /> Single-owner duties (CSV)
              </Button>
              <Button
                variant="outline"
                disabled={empty}
                onClick={() => downloadCsv(workloadRows(insights), "workforce-tracker-workload-by-group.csv")}
              >
                <Download className="size-4" /> Workload by group (CSV)
              </Button>
            </>
          )}
          <Button
            disabled={empty}
            onClick={() =>
              void downloadSummaryPdf({
                scenarioName,
                methodLabel: METHOD_INFO[method].label,
                currency,
                sim,
                comparison,
                ...(insights ? { insights } : {}),
              }).catch(() => toast.error("The PDF couldn't be created. Please try again."))
            }
          >
            <FileText className="size-4" /> One-page summary (PDF)
          </Button>
        </div>
      </section>
    </div>
  );
}
