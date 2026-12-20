import { scrub, scrubContext } from "./privacy";

type LovableErrorOptions = {
  mechanism?: "manual" | "onerror" | "unhandledrejection" | "react_error_boundary";
  handled?: boolean;
  severity?: "error" | "warning" | "info";
};

type LovableEvents = {
  captureException?: (
    error: unknown,
    context?: Record<string, unknown>,
    options?: LovableErrorOptions,
  ) => void;
};

declare global {
  interface Window {
    __lovableEvents?: LovableEvents;
    __lovableReportRuntimeError?: (payload: {
      message: string;
      stack?: string;
      filename?: string;
    }) => void;
  }
}

export function reportLovableError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  // Privacy: this app handles HR data. Never forward the raw error object, and
  // scrub any employee names, responsibilities or salary figures from the text.
  const rawMessage =
    error instanceof Response
      ? `Response ${error.status}`
      : error instanceof Error
        ? error.message
        : String(error);
  const message = scrub(rawMessage);
  const stack = error instanceof Error && error.stack ? scrub(error.stack) : undefined;
  const safeError = new Error(message);
  safeError.name = error instanceof Error ? error.name : "Error";
  if (stack !== undefined) safeError.stack = stack;

  window.__lovableEvents?.captureException?.(
    safeError,
    {
      source: "react_error_boundary",
      route: window.location.pathname,
      ...scrubContext(context),
    },
    {
      mechanism: "react_error_boundary",
      handled: false,
      severity: "error",
    },
  );
  // Prod React does not rethrow boundary-caught errors to window.onerror, so the
  // editor's telemetry never sees them. Forward to lovable.js's reporting hook,
  // which is present only inside the editor preview.
  window.__lovableReportRuntimeError?.({
    message,
    ...(stack !== undefined && { stack }),
    filename: window.location.pathname,
  });
}
