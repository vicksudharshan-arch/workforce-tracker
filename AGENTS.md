<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture
- Employee data is client-only: parsing, analysis and exports run in the browser; no database, and no server function or route may accept employee rows. Why: privacy is the product's core promise.
- The only server call is the smart-matching server function (`src/lib/smart-match.functions.ts`), which accepts a list of responsibility phrases and must not log or persist its input. Why: opt-in AI matching is the single allowed data egress.
- Browser storage goes through `src/lib/storage.ts` only, and writes are skipped in zero-retention mode. Why: one place to guarantee nothing is persisted.
- Never put row data in thrown error messages, console output or error-report context; reports pass through `scrub()` in `src/lib/privacy.ts`. Why: error reporting must not leak HR data.
- Heavy browser libraries (xlsx, papaparse, jspdf) are loaded with dynamic `import()` inside event handlers. Why: keeps them out of SSR and the initial bundle.
- Overlap and cost rules live in `src/lib/ma-tracker.ts` (base logic) and `src/lib/simulation.ts` (what-if layer); tests in `src/test/`. Why: UI stays free of business rules.
- The review type (`mode`) and step live in the URL; decisions per review type are separated by `scenarioForMode()` in `src/lib/simulation.ts`, and department-only rules live in `src/lib/department.ts`. Why: one data set serves both review types without their decisions leaking into each other.
- Filters whose values come from employee data (team, location, manager names) stay in component state, never in the URL. Why: the address is sent to the server on reload and kept in browser history.
