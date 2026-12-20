import { useState } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES, type Currency, type Scenario } from "@/lib/simulation";

type Mode = "new" | "rename" | "duplicate";

const TITLES: Record<Mode, string> = {
  new: "New scenario",
  rename: "Rename scenario",
  duplicate: "Duplicate scenario",
};

export function ScenarioBar({
  scenarios,
  activeId,
  currency,
  onSelect,
  onCreate,
  onRename,
  onDuplicate,
  onDelete,
  onCurrency,
}: {
  scenarios: Scenario[];
  activeId: string;
  currency: Currency;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
  onRename: (name: string) => void;
  onDuplicate: (name: string) => void;
  onDelete: () => void;
  onCurrency: (currency: Currency) => void;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [name, setName] = useState("");
  const active = scenarios.find((s) => s.id === activeId);

  const open = (next: Mode) => {
    setName(
      next === "rename" ? (active?.name ?? "") : next === "duplicate" ? `${active?.name ?? "Scenario"} copy` : "",
    );
    setMode(next);
  };
  const submit = () => {
    const value = name.trim();
    if (!value || !mode) return;
    if (mode === "new") onCreate(value);
    if (mode === "rename") onRename(value);
    if (mode === "duplicate") onDuplicate(value);
    setMode(null);
  };

  return (
    <section className="panel p-5" aria-label="Scenarios">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 space-y-2 sm:w-64">
            <Label
              htmlFor="scenario-select"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Scenario
            </Label>
            <Select value={activeId} onValueChange={onSelect}>
              <SelectTrigger id="scenario-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {scenarios.map((scenario, index) => (
                  <SelectItem key={scenario.id} value={scenario.id}>
                    {scenario.name}
                    {index === 0 ? " (base case)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => open("new")}>
              <Plus className="size-4" /> New
            </Button>
            <Button variant="outline" size="sm" onClick={() => open("duplicate")}>
              <Copy className="size-4" /> Duplicate
            </Button>
            <Button variant="outline" size="sm" onClick={() => open("rename")}>
              <Pencil className="size-4" /> Rename
            </Button>
            <Button variant="outline" size="sm" onClick={onDelete} disabled={scenarios.length < 2}>
              <Trash2 className="size-4" /> Delete
            </Button>
          </div>
        </div>

        <div className="space-y-2 sm:w-40">
          <Label
            htmlFor="currency-select"
            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Currency (display only)
          </Label>
          <Select value={currency} onValueChange={(value) => onCurrency(value as Currency)}>
            <SelectTrigger id="currency-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((code) => (
                <SelectItem key={code} value={code}>
                  {code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Scenarios live in this session. Each one has its own data and decisions; the first is the base
        case that the others are compared with.
      </p>

      <Dialog open={mode !== null} onOpenChange={(value) => !value && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mode ? TITLES[mode] : ""}</DialogTitle>
            <DialogDescription>
              {mode === "duplicate"
                ? "Copies the current data and decisions into a new scenario."
                : mode === "new"
                  ? "Starts an empty scenario you can import data into."
                  : "Give this scenario a name you will recognize."}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="scenario-name">Scenario name</Label>
              <Input
                id="scenario-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Finance merged"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setMode(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim()}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
