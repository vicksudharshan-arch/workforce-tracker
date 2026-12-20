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
import { comparisonRows, downloadCsv, downloadSummaryPdf, overlapRows } from "@/lib/exports";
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
}: {
  scenarioName: string;
  sim: SimResult;
  comparison: ComparisonRow[];
  currency: Currency;
  method: CostMethod;
  onMethod: (method: CostMethod) => void;
}) {
  const money = (value: number) => formatMoney(value, currency);
  const empty = sim.headcount === 0;

  const tiles = [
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
          Savings are the payroll reduction compared with the base case. Add or duplicate scenarios
          above to compare more plans.
        </p>
        <div className="panel mt-5 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Scenario</TableHead>
                <TableHead className="text-right">Headcount</TableHead>
                <TableHead className="text-right">Total payroll</TableHead>
                <TableHead className="text-right">Overlaps</TableHead>
                <TableHead className="text-right">Redundant cost</TableHead>
                <TableHead className="text-right">Savings vs base</TableHead>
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
                    className={`numeric text-right ${row.savings > 0 ? "font-semibold text-success" : ""}`}
                  >
                    {row.isBase ? "—" : money(row.savings)}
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
            onClick={() => downloadCsv(overlapRows(sim), "overlaps.csv")}
          >
            <Download className="size-4" /> Overlaps (CSV)
          </Button>
          <Button
            variant="outline"
            disabled={empty}
            onClick={() => downloadCsv(comparisonRows(comparison), "scenario-comparison.csv")}
          >
            <Download className="size-4" /> Scenario comparison (CSV)
          </Button>
          <Button
            disabled={empty}
            onClick={() =>
              void downloadSummaryPdf({
                scenarioName,
                methodLabel: METHOD_INFO[method].label,
                currency,
                sim,
                comparison,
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
