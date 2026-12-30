import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Layers, ShieldAlert, Users, Wallet } from "lucide-react";
import { toast } from "sonner";

import { DataStep } from "@/components/tracker/DataStep";
import type { DepartmentView } from "@/components/tracker/DepartmentInsights";
import { ModeChooser, ModeSwitch } from "@/components/tracker/ModePicker";
import { OverlapsStep } from "@/components/tracker/OverlapsStep";
import { PrivacyBar } from "@/components/tracker/PrivacyBar";
import { ScenarioBar } from "@/components/tracker/ScenarioBar";
import { SimulateStep } from "@/components/tracker/SimulateStep";
import { SmartMatching } from "@/components/tracker/SmartMatching";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { GROUP_LABEL, departmentInsights, departmentSeed } from "@/lib/department";
import { normalize, seedEmployees, type Employee } from "@/lib/ma-tracker";
import { setSensitiveTerms } from "@/lib/privacy";
import {
  buildAliasMap,
  compareScenarios,
  formatMoney,
  groupKey,
  isMode,
  scenarioForMode,
  simulate,
  uniquePhrases,
  type AnalysisMode,
  type CostMethod,
  type Currency,
  type MatchGroup,
  type RoleStatus,
  type Scenario,
} from "@/lib/simulation";
import { eraseStorage, loadSaved, saveState } from "@/lib/storage";

const title =
  "Role Overlap Tracker: find duplicated responsibilities in a merger or a department review, privately in your browser";
const description =
  "Find duplicated roles, payroll overlap, single-owner duties and uneven workload across two merging organizations or the teams of one department. Private: your HR data is never uploaded.";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { step?: string; mode?: string } => {
    const step = search["step"];
    const mode = search["mode"];
    return {
      ...(typeof mode === "string" ? { mode } : {}),
      ...(typeof step === "string" ? { step } : {}),
    };
  },
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STEPS = [
  { id: "data", label: "Add data", departmentLabel: "Add data" },
  { id: "overlaps", label: "Review overlaps", departmentLabel: "Review overlaps" },
  { id: "simulate", label: "Simulate & export", departmentLabel: "Plan & export" },
] as const;
type StepId = (typeof STEPS)[number]["id"];

const HEADER: Record<AnalysisMode | "none", { eyebrow: string; heading: string; lead: string }> = {
  none: {
    eyebrow: "Role overlap toolkit",
    heading: "Role overlap tracker",
    lead: "Find duplicated responsibilities and what they cost, in a merger or inside one department, privately in your browser. Your HR data is never uploaded.",
  },
  merger: {
    eyebrow: "M&A Integration Toolkit",
    heading: "Merger role overlap tracker",
    lead: "Find duplicated roles and payroll overlap between two merging organizations, privately in your browser. Your HR data is never uploaded.",
  },
  department: {
    eyebrow: "Department & team review",
    heading: "Department responsibility overlap review",
    lead: "Find duplicated effort within and across teams, duties only one person covers, and uneven workload, privately in your browser. Your HR data is never uploaded.",
  },
};

const DEFAULT_VIEW: DepartmentView = { groupBy: "team", only: null, scope: "all" };

type AppState = {
  scenarios: Scenario[];
  activeId: string;
  currency: Currency;
  method: CostMethod;
  zeroRetention: boolean;
  smart: boolean;
  consent: boolean;
  groups: MatchGroup[];
};

const emptyScenario = (id: string, name: string): Scenario => ({
  id,
  name,
  employees: [],
  keepers: {},
  roleStatus: {},
});

const initialState = (): AppState => ({
  scenarios: [emptyScenario("base", "Base case")],
  activeId: "base",
  currency: "USD",
  method: "split",
  zeroRetention: true,
  smart: false,
  consent: false,
  groups: [],
});

const sampleEmployees = (mode: AnalysisMode): Employee[] =>
  (mode === "department" ? departmentSeed : seedEmployees).map((e) => ({
    ...e,
    id: crypto.randomUUID(),
    responsibilities: [...e.responsibilities],
  }));

function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const step: StepId = STEPS.find((s) => s.id === search.step)?.id ?? "data";
  const mode: AnalysisMode | null = isMode(search.mode) ? search.mode : null;
  const goTo = (id: StepId) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, step: id }), replace: true, resetScroll: false });
  const chooseMode = (value: AnalysisMode) => {
    setView(DEFAULT_VIEW);
    void navigate({ to: ".", search: (prev) => ({ ...prev, mode: value }), replace: true, resetScroll: false });
  };

  const [state, setState] = useState<AppState>(initialState);
  const [hydrated, setHydrated] = useState(false);
  // Group and filter choices stay in memory: their values come from the data.
  const [view, setView] = useState<DepartmentView>(DEFAULT_VIEW);

  // Saved data exists only if the visitor turned zero-retention mode off earlier.
  useEffect(() => {
    const saved = loadSaved();
    if (saved) {
      const { mode: savedMode, ...rest } = saved.state;
      setState((prev) => ({ ...prev, ...rest, zeroRetention: false }));
      if (!isMode(search.mode)) chooseMode(savedMode ?? "merger");
      if (saved.migrated) {
        toast.info(
          "We found data saved in this browser from an earlier visit, so saving is on. Turn on zero-retention mode to remove it.",
        );
      }
    }
    setHydrated(true);
    // Runs once on load: saved data is only read when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { scenarios, activeId, currency, zeroRetention } = state;
  const savedMethod = state.method;
  useEffect(() => {
    if (!hydrated) return;
    if (zeroRetention) eraseStorage();
    else saveState({ scenarios, activeId, currency, method: savedMethod, ...(mode ? { mode } : {}) });
  }, [hydrated, zeroRetention, scenarios, activeId, currency, savedMethod, mode]);

  // Tell error reporting which strings must never leave the browser.
  useEffect(() => {
    setSensitiveTerms(
      scenarios.flatMap((s) =>
        s.employees.flatMap((e) => [
          e.name,
          e.title,
          e.department,
          e.team ?? "",
          e.subTeam ?? "",
          e.location ?? "",
          e.manager ?? "",
          ...e.responsibilities,
        ]),
      ),
    );
  }, [scenarios]);

  const isDepartment = mode === "department";
  const reviewMode: AnalysisMode = mode ?? "merger";
  const stored = scenarios.find((s) => s.id === activeId) ?? scenarios[0] ?? emptyScenario("base", "Base case");
  // Each review type only sees its own kinds of decisions.
  const active = useMemo(() => scenarioForMode(stored, reviewMode), [stored, reviewMode]);
  const forMode = useMemo(() => scenarios.map((s) => scenarioForMode(s, reviewMode)), [scenarios, reviewMode]);
  // A department review never removes roles, so it always uses the split estimate.
  const method: CostMethod = isDepartment ? "split" : state.method;
  const alias = useMemo(
    () => (state.smart ? buildAliasMap(state.groups) : new Map<string, string>()),
    [state.smart, state.groups],
  );
  const sim = useMemo(() => simulate(active, method, alias), [active, method, alias]);
  const comparison = useMemo(() => compareScenarios(forMode, method, alias), [forMode, method, alias]);
  const insights = useMemo(
    () => (isDepartment ? departmentInsights(active, sim, alias, view.groupBy) : null),
    [isDepartment, active, sim, alias, view.groupBy],
  );
  // A filter on a group that no longer exists (other scenario, removed people) falls back to all.
  const shownView: DepartmentView =
    view.only && !insights?.groups.some((g) => g.name === view.only) ? { ...view, only: null } : view;
  const phrases = useMemo(() => uniquePhrases(scenarios), [scenarios]);
  const duplicatedKeys = useMemo(() => new Set(sim.overlaps.map((o) => o.key)), [sim]);
  const isDuplicated = (responsibility: string) =>
    duplicatedKeys.has(normalize(alias.get(normalize(responsibility)) ?? responsibility));

  const updateActive = (change: (scenario: Scenario) => Scenario) =>
    setState((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) => (s.id === active.id ? change(s) : s)),
    }));

  const addScenario = (scenario: Scenario) =>
    setState((prev) => ({ ...prev, scenarios: [...prev.scenarios, scenario], activeId: scenario.id }));

  const loadSample = () => {
    if (active.employees.length === 0) {
      updateActive((s) => ({ id: s.id, name: s.name, employees: sampleEmployees(reviewMode), keepers: {}, roleStatus: {} }));
      toast.success("Sample scenario loaded.");
    } else {
      addScenario({
        ...emptyScenario(crypto.randomUUID(), "Sample scenario"),
        employees: sampleEmployees(reviewMode),
      });
      toast.success('Sample loaded as a new scenario, "Sample scenario". Your data is untouched.');
    }
  };

  const importEmployees = (list: Employee[], replace: boolean) => {
    updateActive((s) =>
      replace
        ? { id: s.id, name: s.name, employees: list, keepers: {}, roleStatus: {} }
        : { ...s, employees: [...s.employees, ...list] },
    );
    toast.success(`Imported ${list.length} ${list.length === 1 ? "employee" : "employees"}.`);
    const flagged = list.filter((e) => e.flags && e.flags.length > 0).length;
    if (flagged > 0) {
      toast.warning(`${flagged} ${flagged === 1 ? "row needs" : "rows need"} a check. Look for the flags in the roster.`);
    }
  };

  const removeEmployee = (id: string) =>
    updateActive((s) => {
      const roleStatus = { ...s.roleStatus };
      delete roleStatus[id];
      const keepers = Object.fromEntries(Object.entries(s.keepers).filter(([, keeper]) => keeper !== id));
      return { ...s, employees: s.employees.filter((e) => e.id !== id), roleStatus, keepers };
    });

  const setKeeper = (key: string, employeeId: string | null) =>
    updateActive((s) => {
      const keepers = { ...s.keepers };
      if (employeeId) keepers[key] = employeeId;
      else delete keepers[key];
      return { ...s, keepers };
    });

  const setStatus = (employeeId: string, status: RoleStatus | null) =>
    updateActive((s) => {
      const roleStatus = { ...s.roleStatus };
      if (status) roleStatus[employeeId] = status;
      else delete roleStatus[employeeId];
      return { ...s, roleStatus };
    });

  /** Department review: a duty is either consolidated with its owner or intentional shared coverage. */
  const setDutyMark = (kind: "shared" | "merged", key: string, value: boolean) =>
    updateActive((s) => {
      const shared = { ...s.shared };
      const merged = { ...s.merged };
      delete shared[key];
      delete merged[key];
      if (value) (kind === "shared" ? shared : merged)[key] = true;
      return { ...s, shared, merged };
    });

  const setGroups = (found: string[][]) =>
    setState((prev) => {
      const earlier = new Map(prev.groups.map((g) => [groupKey(g.phrases), g.status]));
      return {
        ...prev,
        groups: found.map((groupPhrases) => {
          const key = groupKey(groupPhrases);
          return { id: key, phrases: groupPhrases, status: earlier.get(key) ?? "pending" };
        }),
      };
    });

  const eraseAll = () => {
    eraseStorage();
    setSensitiveTerms([]);
    setState(initialState());
    setView(DEFAULT_VIEW);
    goTo("data");
    toast.success("All data erased from this browser.");
  };

  const money = (value: number) => formatMoney(value, currency);
  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const next = STEPS[stepIndex + 1];
  const header = HEADER[mode ?? "none"];
  const departmentProps =
    insights && active.employees.length > 0 ? { insights, view: shownView, onView: setView } : null;

  return (
    <div className="min-h-screen bg-background">
      <Toaster position="top-right" />

      <header className="brief-gradient text-surface-foreground">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-surface-foreground/70">
            {header.eyebrow}
          </p>
          <h1 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-5xl">
            {header.heading}
          </h1>
          <p className="mt-4 max-w-2xl text-base text-surface-foreground/80">{header.lead}</p>

          {mode && insights && (
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                icon={<Users className="size-4" />}
                label="People"
                value={String(sim.headcount)}
                hint={`${insights.groups.length} ${(insights.groups.length === 1 ? GROUP_LABEL[insights.groupBy].one : GROUP_LABEL[insights.groupBy].many).toLowerCase()} · payroll ${money(sim.payroll)}`}
              />
              <StatCard
                icon={<Layers className="size-4" />}
                label="Duplicated duties"
                value={String(sim.openOverlaps)}
                hint={`${insights.within} within one ${GROUP_LABEL[insights.groupBy].one.toLowerCase()} · ${insights.across} across · of ${sim.responsibilityCount} tracked`}
              />
              <StatCard
                icon={<Wallet className="size-4" />}
                label="Est. duplicated cost"
                value={money(sim.redundant)}
                hint={`Estimate · ${sim.duplicatedPeople} people involved`}
                highlight
              />
              <StatCard
                icon={<ShieldAlert className="size-4" />}
                label="Single-owner duties"
                value={String(insights.singleOwner.length)}
                hint={`Key-person risk · ${insights.heavy.length} with a heavy load`}
              />
            </div>
          )}

          {mode === "merger" && (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={<Users className="size-4" />}
              label="Headcount"
              value={String(sim.remainingHeadcount)}
              hint={`${active.employees.filter((e) => e.org === "acquirer").length} acquirer · ${active.employees.filter((e) => e.org === "target").length} target${sim.removedCount > 0 ? ` · ${sim.removedCount} removed` : ""}`}
            />
            <StatCard
              icon={<Wallet className="size-4" />}
              label="Combined payroll"
              value={money(sim.remainingPayroll)}
              hint="Annual base salaries"
            />
            <StatCard
              icon={<Layers className="size-4" />}
              label="Duplicated duties"
              value={String(sim.openOverlaps)}
              hint={`of ${sim.responsibilityCount} tracked responsibilities`}
            />
            <StatCard
              icon={<AlertTriangle className="size-4" />}
              label="Redundant spend"
              value={money(sim.redundant)}
              hint={`${sim.duplicatedPeople} people affected`}
              highlight
            />
          </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <PrivacyBar
          zeroRetention={zeroRetention}
          onToggle={(value) => {
            setState((prev) => ({ ...prev, zeroRetention: value }));
            toast.info(
              value
                ? "Zero-retention mode on. Saved data was removed from this browser."
                : "Saving in this browser only. Nothing is uploaded.",
            );
          }}
          onErase={eraseAll}
        />

        {!mode && <ModeChooser onChoose={chooseMode} />}

        {mode && (
          <>
        <ModeSwitch mode={mode} onChange={chooseMode} />

        <ScenarioBar
          scenarios={scenarios}
          activeId={active.id}
          currency={currency}
          onSelect={(id) => setState((prev) => ({ ...prev, activeId: id }))}
          onCreate={(name) => addScenario(emptyScenario(crypto.randomUUID(), name))}
          onRename={(name) => updateActive((s) => ({ ...s, name }))}
          onDuplicate={(name) =>
            addScenario({
              id: crypto.randomUUID(),
              name,
              employees: stored.employees.map((e) => ({ ...e, responsibilities: [...e.responsibilities] })),
              keepers: { ...stored.keepers },
              roleStatus: { ...stored.roleStatus },
              shared: { ...stored.shared },
              merged: { ...stored.merged },
            })
          }
          onDelete={() =>
            setState((prev) => {
              if (prev.scenarios.length < 2) return prev;
              const remaining = prev.scenarios.filter((s) => s.id !== active.id);
              return { ...prev, scenarios: remaining, activeId: remaining[0]?.id ?? "base" };
            })
          }
          onCurrency={(value) => setState((prev) => ({ ...prev, currency: value }))}
        />

        <nav aria-label="Steps" className="grid grid-cols-3 gap-2">
          {STEPS.map((item, index) => {
            const current = item.id === step;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goTo(item.id)}
                aria-current={current ? "step" : undefined}
                className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-center text-xs font-semibold transition-colors sm:flex-row sm:justify-center sm:gap-3 sm:text-sm ${
                  current
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs ${
                    current ? "bg-primary-foreground text-primary" : "bg-muted"
                  }`}
                >
                  {index + 1}
                </span>
                {isDepartment ? item.departmentLabel : item.label}
              </button>
            );
          })}
        </nav>

        {step === "data" && (
          <DataStep
            mode={mode}
            {...(departmentProps ? { department: departmentProps } : {})}
            employees={active.employees}
            currency={currency}
            isDuplicated={isDuplicated}
            onImport={importEmployees}
            onAdd={(employee) => updateActive((s) => ({ ...s, employees: [employee, ...s.employees] }))}
            onRemove={removeEmployee}
            onLoadSample={loadSample}
          />
        )}

        {step === "overlaps" && (
          <OverlapsStep
            scenario={active}
            sim={sim}
            currency={currency}
            method={method}
            onKeeper={setKeeper}
            onStatus={setStatus}
            onReset={() =>
              updateActive((s) =>
                isDepartment
                  ? { id: s.id, name: s.name, employees: s.employees, keepers: {}, roleStatus: s.roleStatus }
                  : { ...s, keepers: {}, roleStatus: {} },
              )
            }
            {...(departmentProps
              ? {
                  department: {
                    ...departmentProps,
                    onShared: (key: string, value: boolean) => setDutyMark("shared", key, value),
                    onMerged: (key: string, value: boolean) => setDutyMark("merged", key, value),
                  },
                }
              : {})}
          >
            <SmartMatching
              enabled={state.smart}
              consent={state.consent}
              groups={state.groups}
              phrases={phrases}
              onEnable={(value) => setState((prev) => ({ ...prev, smart: value }))}
              onConsent={() => setState((prev) => ({ ...prev, consent: true }))}
              onGroups={setGroups}
              onDecision={(id, status) =>
                setState((prev) => ({
                  ...prev,
                  groups: prev.groups.map((g) => (g.id === id ? { ...g, status } : g)),
                }))
              }
            />
          </OverlapsStep>
        )}

        {step === "simulate" && (
          <SimulateStep
            scenarioName={active.name}
            sim={sim}
            comparison={comparison}
            currency={currency}
            method={method}
            onMethod={(value) => setState((prev) => ({ ...prev, method: value }))}
            {...(insights ? { insights } : {})}
          />
        )}

        {next && active.employees.length > 0 && (
          <div className="flex justify-end">
            <Button onClick={() => goTo(next.id)}>
              Next: {isDepartment ? next.departmentLabel : next.label} <ArrowRight className="size-4" />
            </Button>
          </div>
        )}
          </>
        )}
      </main>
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
      <p className="numeric mt-3 truncate text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-surface-foreground/65">{hint}</p>
    </div>
  );
}
