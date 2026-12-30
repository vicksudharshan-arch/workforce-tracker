import { useState } from "react";
import { ShieldAlert, Scale } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  GROUP_BYS,
  GROUP_LABEL,
  groupValue,
  type DepartmentInsights,
  type GroupBy,
} from "@/lib/department";
import type { Employee } from "@/lib/ma-tracker";
import { formatMoney, type Currency } from "@/lib/simulation";

export type Scope = "all" | "within" | "across";
/** Kept in memory only: group names come from the data, so they never go into the page address. */
export type DepartmentView = { groupBy: GroupBy; only: string | null; scope: Scope };

const ALL = "__all__";
const PAGE = 25;
const labelClass = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";

export function GroupBar({
  insights,
  view,
  onView,
  withScope,
}: {
  insights: DepartmentInsights;
  view: DepartmentView;
  onView: (view: DepartmentView) => void;
  withScope?: boolean;
}) {
  const label = GROUP_LABEL[view.groupBy];
  return (
    <section className="panel p-5" aria-label="Group and filter">
      <div className={`grid gap-4 sm:grid-cols-2 ${withScope ? "lg:grid-cols-3" : ""}`}>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="group-by" className={labelClass}>
            Group by
          </Label>
          <Select
            value={view.groupBy}
            onValueChange={(value) => onView({ ...view, groupBy: value as GroupBy, only: null })}
          >
            <SelectTrigger id="group-by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GROUP_BYS.map((key) => (
                <SelectItem key={key} value={key}>
                  {GROUP_LABEL[key].one}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="group-only" className={labelClass}>
            Show
          </Label>
          <Select
            value={view.only ?? ALL}
            onValueChange={(value) => onView({ ...view, only: value === ALL ? null : value })}
          >
            <SelectTrigger id="group-only">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>
                All {label.many.toLowerCase()} ({insights.groups.length})
              </SelectItem>
              {insights.groups.map((group) => (
                <SelectItem key={group.name} value={group.name}>
                  {group.name} ({group.people})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {withScope && (
          <div className="min-w-0 space-y-2">
            <Label htmlFor="group-scope" className={labelClass}>
              Overlaps
            </Label>
            <Select value={view.scope} onValueChange={(value) => onView({ ...view, scope: value as Scope })}>
              <SelectTrigger id="group-scope">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Within and across {label.many.toLowerCase()}</SelectItem>
                <SelectItem value="within">Within one {label.one.toLowerCase()} only</SelectItem>
                <SelectItem value="across">Across {label.many.toLowerCase()} only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
    </section>
  );
}

export function GroupBreakdown({
  insights,
  view,
  currency,
  onView,
}: {
  insights: DepartmentInsights;
  view: DepartmentView;
  currency: Currency;
  onView: (view: DepartmentView) => void;
}) {
  const [shown, setShown] = useState(PAGE);
  const label = GROUP_LABEL[insights.groupBy];
  return (
    <section aria-label={`By ${label.one.toLowerCase()}`}>
      <h2 className="text-lg font-semibold">By {label.one.toLowerCase()}</h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
        Open overlaps inside each {label.one.toLowerCase()} and shared with other{" "}
        {label.many.toLowerCase()}. Select a row to focus on it.
      </p>
      <div className="panel mt-5 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{label.one}</TableHead>
              <TableHead className="text-right">People</TableHead>
              <TableHead className="text-right">Payroll</TableHead>
              <TableHead className="text-right">Avg duties</TableHead>
              <TableHead className="text-right">Overlaps within</TableHead>
              <TableHead className="text-right">Shared with others</TableHead>
              <TableHead className="text-right">Single-owner</TableHead>
              <TableHead className="text-right">Heavy load</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {insights.groups.slice(0, shown).map((group) => {
              const selected = view.only === group.name;
              return (
                <TableRow key={group.name} className={selected ? "bg-accent/10" : ""}>
                  <TableCell className="whitespace-nowrap font-medium">
                    <button
                      type="button"
                      className="text-left underline-offset-4 hover:underline"
                      aria-pressed={selected}
                      onClick={() => onView({ ...view, only: selected ? null : group.name })}
                    >
                      {group.name}
                    </button>
                  </TableCell>
                  <TableCell className="numeric text-right">{group.people}</TableCell>
                  <TableCell className="numeric text-right">{formatMoney(group.payroll, currency)}</TableCell>
                  <TableCell className="numeric text-right">{group.averageLoad.toFixed(1)}</TableCell>
                  <TableCell className="numeric text-right">{group.within}</TableCell>
                  <TableCell className="numeric text-right">{group.across}</TableCell>
                  <TableCell className="numeric text-right">{group.singleOwner}</TableCell>
                  <TableCell className="numeric text-right">{group.heavy}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {insights.groups.length > shown && (
        <Button variant="outline" size="sm" className="mt-4" onClick={() => setShown((n) => n + PAGE)}>
          Show {PAGE} more
        </Button>
      )}
    </section>
  );
}

export function KeyPersonRisk({ insights, view }: { insights: DepartmentInsights; view: DepartmentView }) {
  const [shown, setShown] = useState(PAGE);
  const label = GROUP_LABEL[insights.groupBy];
  const items = view.only
    ? insights.singleOwner.filter((item) => groupValue(item.owner, insights.groupBy) === view.only)
    : insights.singleOwner;
  return (
    <section aria-label="Key-person risk">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <ShieldAlert className="size-5 text-warning-foreground" /> Single-owner responsibilities
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
        Key-person risk: only one person covers each of these, so nobody picks them up during leave or
        if that person moves on. Consider a named backup.
      </p>
      {items.length === 0 ? (
        <div className="panel mt-5 p-6 text-center text-sm text-muted-foreground">
          Every responsibility here has at least two owners.
        </div>
      ) : (
        <>
          <div className="panel mt-5 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Responsibility</TableHead>
                  <TableHead>Only owner</TableHead>
                  <TableHead>{label.one}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.slice(0, shown).map((item) => (
                  <TableRow key={item.key}>
                    <TableCell className="min-w-44 font-medium">
                      {item.responsibility}
                      {item.fromConsolidation && (
                        <Badge variant="secondary" className="ml-2">
                          After consolidation
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="whitespace-nowrap">{item.owner.name}</p>
                      <p className="text-xs text-muted-foreground">{item.owner.title}</p>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {groupValue(item.owner, insights.groupBy)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <p className="text-sm text-muted-foreground">
              Showing {Math.min(shown, items.length).toLocaleString("en-US")} of{" "}
              {items.length.toLocaleString("en-US")} single-owner responsibilities
              {view.only ? ` in ${view.only}` : ""}.
            </p>
            {shown < items.length && (
              <Button variant="outline" size="sm" onClick={() => setShown((n) => n + PAGE)}>
                Show {PAGE} more
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function Workload({ insights, view }: { insights: DepartmentInsights; view: DepartmentView }) {
  const [shown, setShown] = useState(10);
  const inView = (list: Employee[]) =>
    view.only ? list.filter((p) => groupValue(p, insights.groupBy) === view.only) : list;
  const heavy = inView(insights.heavy);
  const light = inView(insights.light);
  const people = [
    ...heavy.map((person) => ({ person, kind: "Heavy load" as const })),
    ...light.map((person) => ({ person, kind: "Light load" as const })),
  ];
  return (
    <section aria-label="Workload">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Scale className="size-5 text-accent" /> Workload balance
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
        A typical person here holds {insights.typicalLoad}{" "}
        {insights.typicalLoad === 1 ? "responsibility" : "responsibilities"}. {heavy.length}{" "}
        {heavy.length === 1 ? "person carries" : "people carry"} a heavy load ({insights.heavyFrom} or
        more)
        {insights.typicalLoad >= 2
          ? ` and ${light.length} a light load (${insights.lightUpTo} or fewer)`
          : ""}
        . This counts duties only, not how long each one takes.
      </p>
      {people.length === 0 ? (
        <div className="panel mt-5 p-6 text-center text-sm text-muted-foreground">
          Responsibilities are spread evenly: nobody stands out.
        </div>
      ) : (
        <>
          <div className="panel mt-5 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Person</TableHead>
                  <TableHead>{GROUP_LABEL[insights.groupBy].one}</TableHead>
                  <TableHead className="text-right">Duties</TableHead>
                  <TableHead>Load</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {people.slice(0, shown).map(({ person, kind }) => (
                  <TableRow key={person.id}>
                    <TableCell>
                      <p className="whitespace-nowrap font-medium">{person.name}</p>
                      <p className="text-xs text-muted-foreground">{person.title}</p>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {groupValue(person, insights.groupBy)}
                    </TableCell>
                    <TableCell className="numeric text-right">{insights.load.get(person.id) ?? 0}</TableCell>
                    <TableCell>
                      <Badge
                        className={
                          kind === "Heavy load"
                            ? "bg-warning text-warning-foreground hover:bg-warning"
                            : "bg-muted text-muted-foreground hover:bg-muted"
                        }
                      >
                        {kind}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {people.length > shown && (
            <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                Showing {shown} of {people.length.toLocaleString("en-US")} people.
              </p>
              <Button variant="outline" size="sm" onClick={() => setShown((n) => n + 25)}>
                Show 25 more
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
