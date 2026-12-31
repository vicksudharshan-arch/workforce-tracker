# Workforce Tracker

Finds duplicated responsibilities across a workforce: after a merger or acquisition, or within a large department. It shows who overlaps, what that overlap costs as an estimate, and where one person is the only one covering a duty. Everything runs in your browser.

## The problem

When two organizations merge, or a large team grows, the same duty often sits with several people under different job titles. Spreadsheets don't show this clearly. Leaders can't easily see which duties overlap, what the overlap costs, or where a single person is the only one covering something critical.

## What it does

Choose one of two review types at the start.

- **Merger / acquisition.** Compares two organizations, either as two files or one file with an Organization column. Finds duties held in both and estimates the payroll tied up in that overlap.
- **Department / team review.** Uses one file, grouped by team, sub-team, location or manager. Finds duplicated duties within and across teams, duties with a single owner (key-person risk), and uneven workload.

Results describe overlap and workload, not layoffs. Costs are labelled as estimates. You can mark intentional shared coverage, such as shift cover, so it isn't counted as redundant. Scenarios let you reassign or consolidate responsibilities and compare the results side by side.

## How it works

1. **Choose a review type.**
2. **Import.** Upload Excel (`.xlsx`, `.xls`), CSV (comma, semicolon or tab separated), TSV, TXT or JSON, or paste cells from a spreadsheet. Map the columns (name, title, department, salary, responsibilities) and preview five rows. Presets for common HR exports pre-fill the mapping. You can download a blank template or a sample file.
3. **Review overlaps.** Each duplicated duty shows who holds it and the estimated cost. Mark intentional coverage where it applies.
4. **Simulate.** Reassign or consolidate responsibilities, and compare scenarios.
5. **Export.** Download results as CSV or a one-page PDF summary.

**Cost method.** By default, a person's salary is split evenly across their responsibilities, and every owner beyond the first counts toward the overlap. An alternative counts the full salary of removed roles only. The Assumptions panel explains both.

**AI matching (optional, off by default).** Groups responsibilities that mean the same thing but are worded differently. It sends only the responsibility phrases: no names, titles, departments or salaries. It asks for consent first, and you review every match before it changes results. Exact matching works without it.

**Privacy.** Data is processed in your browser. Zero-retention mode is on by default, so nothing is saved between visits. **Erase all data** clears everything.

## Limitations

- **Estimates, not decisions.** Costs are based only on salary data and responsibility text. They don't include severance, benefits, contracts or actual workload. This is not an HR or legal tool.
- **Depends on wording.** Vague responsibility descriptions produce weak matches. AI matching helps, but its matches need review.
- **Pay formats.** Hourly pay is flagged, not silently treated as annual. Monthly pay recorded only in a "Pay frequency" column isn't supported.
- **Names.** "Last, First" name formats aren't supported.
- **Currency.** Mixed currencies are flagged, not converted.
- **One organization per department file.**
- **HR software layouts** (BambooHR, Gusto, Rippling, Workday, ADP, HiBob, Deel) are assumed from typical exports. They have not been checked against real exports.

## Current status

- **Working:** merger mode; department mode with several thousand employees; scenarios; CSV and PDF export; zero-retention mode; Erase all data.
- **Testing:** the latest test run covered Excel, CSV, TSV, TXT, JSON and pasted data in both modes, with totals checked against hand calculations on made-up data. Lovable reported all scenarios passing.
- **Not yet verified:** AI matching in the latest round, and real HR exports from any vendor.
- **Name:** renamed from Responsibility Mapper / Merger Role Overlap Tracker. The rename may still be rolling out, and saved data should still load.
