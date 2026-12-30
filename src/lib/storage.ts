import { LEGACY_STORAGE_KEY, seedEmployees, type Employee } from "./ma-tracker";
import { isMode, type AnalysisMode, type CostMethod, type Currency, type Scenario } from "./simulation";

/** The only place the app touches browser storage. */
const STORAGE_PREFIX = "ma-org-tracker:";
const STORAGE_KEY = `${STORAGE_PREFIX}v2`;

export type PersistedState = {
  scenarios: Scenario[];
  activeId: string;
  currency: Currency;
  method: CostMethod;
  /** Review type in use when the data was saved. */
  mode?: AnalysisMode;
};

const isScenario = (value: unknown): value is Scenario =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Scenario).id === "string" &&
  typeof (value as Scenario).name === "string" &&
  Array.isArray((value as Scenario).employees);

export function loadSaved(): { state: PersistedState; migrated: boolean } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.scenarios) && parsed.scenarios.length > 0 && parsed.scenarios.every(isScenario)) {
        const scenarios = parsed.scenarios.map((s) => ({
          ...s,
          keepers: s.keepers ?? {},
          roleStatus: s.roleStatus ?? {},
        }));
        return {
          migrated: false,
          state: {
            scenarios,
            activeId: scenarios.some((s) => s.id === parsed.activeId)
              ? (parsed.activeId as string)
              : (scenarios[0]?.id ?? "base"),
            currency: parsed.currency ?? "USD",
            method: parsed.method === "removed" ? "removed" : "split",
            ...(isMode(parsed.mode) ? { mode: parsed.mode } : {}),
          },
        };
      }
    }

    // Data saved by the first version of the app.
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacy) return null;
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    if (legacy === JSON.stringify(seedEmployees)) return null; // untouched sample data
    const employees = JSON.parse(legacy) as Employee[];
    if (!Array.isArray(employees) || employees.length === 0) return null;
    return {
      migrated: true,
      state: {
        scenarios: [{ id: "base", name: "Base case", employees, keepers: {}, roleStatus: {} }],
        activeId: "base",
        currency: "USD",
        method: "split",
      },
    };
  } catch {
    return null;
  }
}

export function saveState(state: PersistedState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
}

/** Removes every key this app has ever written, in local and session storage. */
export function eraseStorage() {
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      const keys: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key && key.startsWith(STORAGE_PREFIX)) keys.push(key);
      }
      for (const key of keys) store.removeItem(key);
    } catch {
      /* storage unavailable */
    }
  }
}
