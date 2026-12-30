import { useMemo, useRef, useState } from "react";
import { AlertTriangle, FileSpreadsheet, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { downloadTemplate } from "@/lib/exports";
import {
  ImportError,
  PRESETS,
  autoMap,
  buildAll,
  fieldsFor,
  issueMessages,
  parseFile,
  parseText,
  usesOrgColumn,
  type Field,
  type Mapping,
  type PresetId,
  type Table as DataTable,
} from "@/lib/import-data";
import { ORG_LABEL, type Employee, type Org } from "@/lib/ma-tracker";
import { teamOf } from "@/lib/department";
import { formatMoney, type AnalysisMode, type Currency } from "@/lib/simulation";

type Dataset = { id: number; name: string; table: DataTable; mapping: Mapping; fileOrg: Org };

const friendly = (error: unknown) =>
  error instanceof ImportError ? error.message : "We couldn't read that data. Please check the file and try again.";

export function ImportPanel({
  mode,
  existingCount,
  currency,
  onImport,
  onClose,
}: {
  mode: AnalysisMode;
  existingCount: number;
  currency: Currency;
  onImport: (employees: Employee[], replace: boolean) => void;
  onClose: () => void;
}) {
  const [preset, setPreset] = useState<PresetId>("generic");
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [anonymize, setAnonymize] = useState(false);
  const [replace, setReplace] = useState(true);
  const [pasted, setPasted] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const fileInput = useRef<HTMLInputElement>(null);

  const addTables = (items: { name: string; table: DataTable; orgHint: Org | null }[]) => {
    setDatasets((prev) => [
      ...prev,
      ...items.map((item, index) => ({
        id: nextId.current++,
        name: item.name,
        table: item.table,
        mapping: autoMap(item.table.headers, preset, mode),
        // A file or sheet named "Target…" or "Acquirer…" picks its side; otherwise they alternate.
        fileOrg: item.orgHint ?? (((prev.length + index) % 2 === 0 ? "acquirer" : "target") as Org),
      })),
    ]);
  };

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setBusy(true);
    const loaded: { name: string; table: DataTable; orgHint: Org | null }[] = [];
    for (const file of files) {
      try {
        for (const sheet of await parseFile(file)) {
          loaded.push({
            name: sheet.label ? `${file.name} · ${sheet.label}` : file.name,
            table: sheet.table,
            orgHint: sheet.orgHint,
          });
        }
      } catch (error) {
        toast.error(`${file.name}: ${friendly(error)}`);
      }
    }
    addTables(loaded);
    setBusy(false);
  };

  const handlePaste = async () => {
    try {
      const table = await parseText(pasted, pasted.includes("\t") ? { delimiter: "\t" } : {});
      addTables([{ name: "Pasted data", table, orgHint: null }]);
      setPasted("");
    } catch (error) {
      toast.error(friendly(error));
    }
  };

  const changePreset = (value: PresetId) => {
    setPreset(value);
    setDatasets((prev) => prev.map((d) => ({ ...d, mapping: autoMap(d.table.headers, value, mode) })));
  };

  const patch = (id: number, change: Partial<Dataset>) =>
    setDatasets((prev) => prev.map((d) => (d.id === id ? { ...d, ...change } : d)));

  const startIndex = replace ? 0 : existingCount;
  const built = useMemo(
    () => buildAll(datasets, { anonymize, startIndex, mode }),
    [datasets, anonymize, startIndex, mode],
  );
  const messages = issueMessages(built.issues);

  return (
    <section className="panel p-6" aria-label="Import data">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Import data</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Files are read on your device. Nothing is uploaded.
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Close import" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="preset" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Exported from…
          </Label>
          <Select value={preset} onValueChange={(value) => changePreset(value as PresetId)}>
            <SelectTrigger id="preset">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRESETS.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {mode === "department"
              ? "Export a CSV or Excel report of employees with job title, team, salary and responsibilities, then drop it here."
              : "Export a CSV or Excel report of employees with job title, department, salary and responsibilities, then drop it here."}
          </p>
        </div>

        <div className="space-y-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Templates
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void downloadTemplate("blank", "csv", mode)}>
              Download blank template (CSV)
            </Button>
            <Button variant="outline" size="sm" onClick={() => void downloadTemplate("blank", "xlsx", mode)}>
              Download blank template (XLSX)
            </Button>
            <Button variant="outline" size="sm" onClick={() => void downloadTemplate("sample", "csv", mode)}>
              Download sample file (CSV)
            </Button>
            <Button variant="outline" size="sm" onClick={() => void downloadTemplate("sample", "xlsx", mode)}>
              Download sample file (XLSX)
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void handleFiles(Array.from(event.dataTransfer.files));
          }}
          className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors ${
            dragging ? "border-accent bg-accent/10" : "border-border bg-muted/40"
          }`}
        >
          <Upload className="size-6 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Drag and drop files here</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {mode === "department"
              ? "CSV, TSV, TXT, XLSX, XLS or JSON. One file with everyone in the department is enough; several files or sheets are combined."
              : "CSV, TSV, TXT, XLSX, XLS or JSON. Add two files (or a workbook with one sheet per company) to mark one as Acquirer and one as Target."}
          </p>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".csv,.tsv,.txt,.xlsx,.xls,.json"
            aria-label="Choose files"
            className="sr-only"
            onChange={(event) => {
              void handleFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            {busy ? "Reading…" : "Choose files"}
          </Button>
        </div>

        <div className="space-y-2">
          <Label htmlFor="paste" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Or paste from a spreadsheet
          </Label>
          <Textarea
            id="paste"
            rows={5}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            placeholder="Copy the cells, including the header row, and paste them here"
            className="font-mono text-xs"
          />
          <Button variant="outline" size="sm" disabled={!pasted.trim()} onClick={() => void handlePaste()}>
            Use pasted data
          </Button>
        </div>
      </div>

      {datasets.map((dataset) => (
        <DatasetCard
          key={dataset.id}
          dataset={dataset}
          mode={mode}
          anonymize={anonymize}
          startIndex={startIndex}
          currency={currency}
          onMapping={(field, index) => patch(dataset.id, { mapping: { ...dataset.mapping, [field]: index } })}
          onOrg={(org) => patch(dataset.id, { fileOrg: org })}
          onRemove={() => setDatasets((prev) => prev.filter((d) => d.id !== dataset.id))}
        />
      ))}

      {datasets.length > 0 && (
        <div className="mt-6 space-y-4 border-t pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-6">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={anonymize} onCheckedChange={(value) => setAnonymize(value === true)} />
              Anonymize names on import (for example "Finance-01")
            </label>
            {existingCount > 0 && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={replace} onCheckedChange={(value) => setReplace(value === true)} />
                Replace the {existingCount} employees already in this scenario
              </label>
            )}
          </div>

          {messages.length > 0 && (
            <ul className="space-y-2 rounded-md border border-warning/40 bg-warning/10 p-4 text-sm" aria-label="Import checks">
              {messages.map((message) => (
                <li key={message} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
                  <span>{message}</span>
                </li>
              ))}
            </ul>
          )}

          <Button
            disabled={built.employees.length === 0}
            onClick={() => {
              onImport(built.employees, replace);
              setDatasets([]);
            }}
          >
            Import {built.employees.length} {built.employees.length === 1 ? "employee" : "employees"}
          </Button>
        </div>
      )}
    </section>
  );
}

function DatasetCard({
  dataset,
  mode,
  anonymize,
  startIndex,
  currency,
  onMapping,
  onOrg,
  onRemove,
}: {
  dataset: Dataset;
  mode: AnalysisMode;
  anonymize: boolean;
  startIndex: number;
  currency: Currency;
  onMapping: (field: Field, index: number) => void;
  onOrg: (org: Org) => void;
  onRemove: () => void;
}) {
  const { table, mapping, fileOrg } = dataset;
  const preview = useMemo(
    () =>
      buildAll([{ table: { headers: table.headers, rows: table.rows.slice(0, 5) }, mapping, fileOrg }], {
        anonymize,
        startIndex,
        mode,
      }).employees,
    [table, mapping, fileOrg, anonymize, startIndex, mode],
  );
  const orgFromColumn = usesOrgColumn(table, mapping);
  const isDepartment = mode === "department";

  return (
    <div className="mt-6 rounded-lg border p-4" role="group" aria-label={`Data from ${dataset.name}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" />
          <p className="truncate text-sm font-semibold">{dataset.name}</p>
          <span className="shrink-0 text-xs text-muted-foreground">
            {table.rows.length} rows · {table.headers.length} columns
          </span>
        </div>
        <Button variant="ghost" size="icon" aria-label={`Remove ${dataset.name}`} onClick={onRemove}>
          <X className="size-4" />
        </Button>
      </div>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Match your columns
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fieldsFor(mode).map((field) => (
          <div key={field.key} className="space-y-1.5">
            <Label htmlFor={`map-${dataset.id}-${field.key}`} className="text-xs">
              {field.label}
            </Label>
            <Select
              value={String(mapping[field.key])}
              onValueChange={(value) => onMapping(field.key, Number(value))}
            >
              <SelectTrigger id={`map-${dataset.id}-${field.key}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="-1">Not in file</SelectItem>
                {table.headers.map((header, index) => (
                  <SelectItem key={`${header}-${index}`} value={String(index)}>
                    {header}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        {!isDepartment && (
        <div className="space-y-1.5">
          <Label htmlFor={`org-${dataset.id}`} className="text-xs">
            This file is from the
          </Label>
          <Select value={fileOrg} onValueChange={(value) => onOrg(value as Org)} disabled={orgFromColumn}>
            <SelectTrigger id={`org-${dataset.id}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="acquirer">Acquirer</SelectItem>
              <SelectItem value="target">Target</SelectItem>
            </SelectContent>
          </Select>
          {orgFromColumn && (
            <p className="text-xs text-muted-foreground">Using the Organization column instead.</p>
          )}
          {!orgFromColumn && mapping.org >= 0 && (
            <p className="text-xs text-muted-foreground">
              The Organization column has the same value on every row, so choose the side here.
            </p>
          )}
        </div>
        )}
      </div>

      <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Preview (first {preview.length} rows)
      </p>
      <div className="mt-2 overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Job title</TableHead>
              <TableHead>{isDepartment ? "Team" : "Department"}</TableHead>
              <TableHead>{isDepartment ? "Location / manager" : "Organization"}</TableHead>
              <TableHead className="text-right">Salary</TableHead>
              <TableHead>Responsibilities</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.map((person) => (
              <TableRow key={person.id}>
                <TableCell className="whitespace-nowrap font-medium">{person.name}</TableCell>
                <TableCell>{person.title}</TableCell>
                <TableCell>
                  {isDepartment
                    ? [teamOf(person), person.subTeam].filter(Boolean).join(" · ")
                    : person.department}
                </TableCell>
                <TableCell>
                  {isDepartment
                    ? [person.location, person.manager].filter(Boolean).join(" · ") || "—"
                    : ORG_LABEL[person.org]}
                </TableCell>
                <TableCell className="numeric text-right">
                  {formatMoney(person.salary, currency)}
                </TableCell>
                <TableCell className="min-w-56 text-xs text-muted-foreground">
                  {person.responsibilities.length > 0 ? person.responsibilities.join(" · ") : "None found"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
