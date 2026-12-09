# Inspectors Report — Technical Handover

Last updated: 2026-12-09

## Branding\n- User-facing app name: `Inspectors Report`.\n- PWA/browser title and manifest use the new name and navy/blue inspection icon.\n- Capacitor `appName` is `Inspectors Report`; the existing Android `appId` remains unchanged to preserve upgrade compatibility and local IndexedDB data.\n- Android CI generates native launcher icons from `public/app-icon.svg` using Capacitor Assets.\n\n## Repository state
- Repository: `tanees-ahmad-10/Report-Maker-App`
- Active development branch: `feature/accounts-bottom-nav-urdu-history`
- Latest branding commits: `21719108a9032cce1d6b9ad14b6a436489e6be3b` (SVG app icon), `c811ea878ba32a3ffcabe3e3defc248d9b8d2f6e` (Capacitor app name), `ca4a37e47e625404cda79db0050679abd4e20e5b` (PWA manifest), `8613a34197ba2459ccc01f7184c5ca7fa2c9e1e5` (browser title), `7cda05c395d66d93b685d4f6801f4be1db8b7949` (visible app chrome), and `b19964b952fad808539063eda3ab58c0f0b91540` (Android icon generation in CI).
- The feature branch is separate from `main`; do not assume changes are merged.
- Android APK validation is performed through GitHub Actions. Never describe a build as successful until its workflow run reports success.

## Architecture
- React + Vite frontend; Capacitor packages the web app for Android.
- Offline-first storage uses IndexedDB database `text-to-pdf-manager`, schema version 4.
- IndexedDB stores: `documents`, `employees`, `backups`, `collections`, `submissions`, and `pdfVersions`.
- `src/services/database.js`: IndexedDB access, report persistence, PDF versions, backup/restore.
- `src/App.jsx`: navigation, quick PDF creation, weekly/monthly aggregation, Report History, backup/restore.
- `src/DailyCollections.jsx`: Daily Reports page; saves each person's report to a collection and submission, then optionally generates a combined PDF.
- `src/EmployeeDirectory.jsx`: Accounts directory and per-employee calendar; calendar report saves use the same collections/submissions stores.
- `src/services/pdfService.js`: PDF generation and printing.
- `src/services/urdu.js`: approximate Roman Urdu conversion.

## Current features
- Bottom navigation: Daily, Accounts, Create, Reports, More.
- Employee Accounts directory with active/inactive status and calendar.
- Daily reports can be saved one person at a time and edited.
- Daily combined PDFs are optional and stored as PDF versions plus document history records.
- Weekly/monthly reports group daily employee submissions by employee and date.
- Report History contains generated PDFs and now also projects individual saved account/daily submissions as printable history rows. Projected rows do not duplicate or mutate the underlying submission and are not independently deletable.
- Urdu text output and optional approximate Roman Urdu conversion.
- On-device snapshots and JSON backup/restore.

## Urdu PDF and employee language preferences

- Urdu PDF rendering uses the bundled Noto Naskh Arabic font and jsPDF Arabic shaping. `isInputRtl` is intentionally not combined with already-shaped glyphs because it reorders the text a second time.
- Accounts stores a per-employee `pdfLanguage` preference (`urdu` or `roman`). Weekly/monthly PDFs use that preference per employee; original saved report text is not modified. Existing employees default to Urdu.

## Recent fixes
- `3ee0391ba92c40ba69df6ea6cfac846483addaa3`: null-safe employee calendar lookups and filtering of invalid rows/submissions; this fixed the reported null `id` crash path.
- `3f7d380acd7a865f189c14c76cc8e6f09e323811`: Report History now includes individual saved submissions from Accounts/Daily collections as derived printable entries.
- `91b08ca43dfe9075db0136ecbb9a915be07fd184`: Account calendar saves refresh the shared app data so other screens see new entries.
- `4105445567d439cb5550d16e8ea1284414a93548`: weekly/monthly aggregation no longer discards a saved submission solely because its member link is absent from the collection's current member array; it still requires a valid name and report text.

## Latest Urdu/language commits
- `a1cacb66a0298284120c6e8166b27e7b691dca37`: remove the second RTL reorder after Arabic glyph shaping in PDF output.
- `06a500a549493803fe2b148902d911dba4e9caa7`: add per-employee Urdu/Roman Urdu preference in Accounts.
- `ebb479b7ba443c4f07a8364d0a35188b1d2e5535`: apply each employee's language preference to weekly/monthly PDF output.

## Verification and pending work
- Branding update triggers Android Debug APK GitHub Actions validation. Confirm the latest feature-branch run succeeds before distributing an APK; launcher icon generation now runs in CI from `public/app-icon.svg`.
- Manual Android verification is still required for: save from Accounts calendar; confirm entry in Daily; confirm weekly and monthly preview and generated PDFs; confirm Report History row and Reprint; confirm editing an existing report does not duplicate it; confirm data survives app restart.
- Preserve IndexedDB data during updates. Do not ask the user to clear app data or uninstall the app as a routine troubleshooting step.
- Keep this file updated whenever architecture, features, bugs, fixes, commits, or pending tasks change.
