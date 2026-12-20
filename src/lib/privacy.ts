/**
 * Keeps employee data out of error reports. The app registers the sensitive
 * strings it currently holds in memory; anything sent to error reporting is
 * passed through scrub() first.
 */
let sensitiveTerms: string[] = [];

export function setSensitiveTerms(terms: string[]) {
  sensitiveTerms = Array.from(new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 3))).sort(
    (a, b) => b.length - a.length,
  );
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function scrub(text: string): string {
  let out = text;
  for (const term of sensitiveTerms) {
    out = out.replace(new RegExp(escapeRegExp(term), "gi"), "[redacted]");
  }
  // Salaries and other long numbers.
  out = out.replace(/\d[\d,.]{3,}/g, "[number]");
  // Quoted snippets that parsers echo back (e.g. JSON.parse errors).
  out = out.replace(/"[^"\n]{3,}"/g, '"[redacted]"');
  return out;
}

export function scrubContext(context: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    if (typeof value === "string") safe[key] = scrub(value);
    else if (typeof value === "number" || typeof value === "boolean") safe[key] = value;
    // Objects and arrays are dropped: they could carry row data.
  }
  return safe;
}
