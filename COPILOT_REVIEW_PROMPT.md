# GitHub Copilot Agent Review — Daily Report Collection

This repository ZIP already contains an initial source-code implementation of Daily Report Collections. Do not assume it is perfect or fully tested. Inspect the actual files and improve/fix the implementation in this repository.

## First inspect
- `src/DailyCollections.jsx`
- `src/services/database.js`
- `src/services/pdfService.js`
- `src/App.jsx`
- `src/styles.css`
- `README.md`
- `public/sw.js`

## Required behavior
1. New collection automatically includes every active regular employee.
2. HR can add extra employees manually and remove a member from that date without deleting the permanent employee record.
3. One-day-only additions must not become permanent regular employees.
4. Each member starts Pending.
5. HR saves an employee report as it arrives; status changes to Received only after IndexedDB confirms the write.
6. HR can close the app entirely and resume the same collection later with all saved submissions and statuses.
7. Editing an existing report must update its existing submission, not create duplicates.
8. Show expected, received, pending and completion percentage.
9. Draft PDF must be marked incomplete and list pending employees.
10. Final PDF must only be enabled after all active expected members have submitted.
11. Finalized collections can be explicitly reopened; previous PDF versions must remain in history.
12. Weekly/monthly employee-wise summaries must include received submissions from collections and avoid duplicates.
13. Automatic and manual backups must include collections, members, pending/received state, submissions and PDF version metadata/files as applicable.
14. Existing IndexedDB data from schema version 3 must be migrated safely to version 4 without clearing old reports.
15. Android Capacitor and PC PWA must remain offline-capable. This repository uses IndexedDB in the existing app; do not claim it uses SQLite unless you actually implement and test that migration.

## Tasks
- Audit the current implementation against each behavior above.
- Fix bugs and edge cases directly in the code.
- Add automated tests if a suitable test framework is present; otherwise add a clear manual acceptance checklist.
- Verify collection state recalculation after member additions/removals and report edits.
- Verify old backup format compatibility and new backup restore behavior.
- Verify PWA cache versioning and Android bundled assets.
- Run `npm install`, `npm run build`, and any tests/lint/type checks available.
- If the environment cannot install dependencies or Android SDK is missing, state the exact blocker and do not claim the build/device test passed.
- Update README with verified behavior and actual test results.

Do not replace working app features or provide only a plan. Make the fixes in the repository and summarize exact files changed and commands actually run.
