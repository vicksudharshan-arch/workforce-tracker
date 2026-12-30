import { Building2, UsersRound } from "lucide-react";

import type { AnalysisMode } from "@/lib/simulation";

const MODES: { id: AnalysisMode; label: string; text: string; icon: React.ReactNode }[] = [
  {
    id: "merger",
    label: "Merger / acquisition",
    text: "Compare two organizations that are coming together. Find roles and duties that both sides cover, and what the overlap costs.",
    icon: <Building2 className="size-5" />,
  },
  {
    id: "department",
    label: "Department / team review",
    text: "Look inside one organization. Find duplicated effort within and across teams, duties only one person covers, and uneven workload.",
    icon: <UsersRound className="size-5" />,
  },
];

/** The first screen: pick what kind of review this is. */
export function ModeChooser({ onChoose }: { onChoose: (mode: AnalysisMode) => void }) {
  return (
    <section aria-label="Choose a review type">
      <h2 className="text-xl font-semibold">What would you like to review?</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        You can switch at any time. Either way, your data stays in your browser.
      </p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onChoose(item.id)}
            className="panel flex flex-col items-start gap-3 p-6 text-left transition-colors hover:border-accent focus-visible:border-accent focus-visible:outline-hidden"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-accent/15 text-accent">
              {item.icon}
            </span>
            <span className="text-lg font-semibold">{item.label}</span>
            <span className="text-sm text-muted-foreground">{item.text}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Compact switch shown once a review type is chosen. */
export function ModeSwitch({ mode, onChange }: { mode: AnalysisMode; onChange: (mode: AnalysisMode) => void }) {
  return (
    <div role="group" aria-label="Review type" className="grid grid-cols-2 gap-1 rounded-lg border bg-card p-1">
      {MODES.map((item) => {
        const current = item.id === mode;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={current}
            onClick={() => !current && onChange(item.id)}
            className={`rounded-md px-2 py-2 text-center text-xs font-semibold transition-colors sm:text-sm ${
              current ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
