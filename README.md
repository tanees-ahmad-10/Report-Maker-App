# Inspectors Report — Offline Edition

A local-first inspection reporting app for Android and PC. It uses one React + Vite codebase, runs offline after installation/setup, and does not require a cloud database.

## Included features

- Daily report with multiple employees
- Daily Reports page: save each person’s report as it arrives and resume later
- Generate one combined daily PDF when you decide all reports for that day have been entered
- Edit saved entries and reopen earlier PDF versions
- Permanent employee Accounts directory with search, edit, activate/deactivate
- Bottom navigation for Daily, Accounts, Create, Reports and More
- Recently used employee-name directory
- Weekly and monthly employee-wise consolidated reports
- A4 PDF generation with a bundled Noto Naskh Arabic font for Urdu/Arabic output, report history, search and reprint
- Optional approximate Urdu-to-Roman-Urdu PDF output without changing saved source text
- Daily collection PDF versions also appear in Report History
- Local IndexedDB storage on each device, including durable collection/member/submission records
- Automatic on-device snapshots (latest five retained)
- Manual JSON backup including saved daily entries, PDF versions and older collection data
- Restore an automatic snapshot or import a portable backup
- Android PDF sharing through the Android share/print sheet
- Installable offline PWA for PC
- Capacitor Android project configuration

## Data and offline behavior

- The PC PWA stores records in that browser profile's IndexedDB.
- The Android Capacitor app stores records in its WebView IndexedDB, inside the app's private data area.
- The two devices have separate databases. There is no cloud sync.
- Export a JSON backup on one device and import it on the other to transfer data.
- Automatic snapshots are local safety copies, not protection against uninstalling the app, clearing app/browser data, or losing the device. Export manual backups regularly to another location.
- The app interface and PDF generation work offline after the PWA has been installed/cached or the Android APK has been installed. The Urdu font is bundled locally; no font CDN is required.

## Requirements

- Node.js 20+
- npm
- For Android: Android Studio, Android SDK and JDK 21

## Run on PC

```bash
npm install
npm run dev
```

For an offline-installable PWA, build and deploy the `dist/` folder over HTTPS (or run on localhost):

```bash
npm run build
npm run preview
```

Open the site once while online, then use the browser's **Install app** option. After installation and the first successful load, the app shell and built JS/CSS assets are cached for offline use. Browser storage is local to that browser profile.

## Build Android APK

Generate the Android project once, then sync the web app into it:

```bash
npm install
npm run android:add
npm run android:sync
npm run android:open
```

In Android Studio, wait for Gradle sync, then choose **Build > Build Bundle(s) / APK(s) > Build APK(s)**. The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. For later web-code changes, run:

```bash
npm run android:sync
```

`npm run android:add` is a one-time setup step; do not rerun it for later updates. Android Studio and the Android SDK are required to compile and install the APK.

To build a release variant, run `cd android && ./gradlew assembleRelease`. Without a configured release signing key, Gradle produces `android/app/build/outputs/apk/release/app-release-unsigned.apk`; this unsigned APK must be signed before normal installation or distribution.

The app UI is bundled into the Android app, so opening it does not require Vercel or an internet connection. Android backup export uses the system share sheet; PDF output uses the Android share/print sheet.

## Backup and transfer

Open **Backup & Restore**:

1. **Automatic snapshots:** created after meaningful report changes and keep the latest five snapshots on that device. They can be restored from the same screen.
2. **Manual export:** creates a portable `.json` backup containing employee names, daily and period reports, saved entries, PDF versions and older collection/member/submission data.
3. **Restore / transfer:** choose a backup file from either device. Restoring replaces the current local records, so export the current data first if needed.

For a safe transfer: export on Android, copy the JSON file to the PC, then import it in the PC app (or vice versa).

## Existing data migration

The updated app upgrades the existing IndexedDB database from version 3 to version 4 in place, adding collections, submissions and PDF-version stores without clearing existing reports. If your old data was stored in a browser-based deployment and you move to the Android APK, the Android app has a separate storage origin; export a backup from the old app and import it into the APK.

## Important notes

- No cloud database, login, analytics or remote API is used by this project.
- PC browser storage can be removed by clearing site data. Android app-private data can be removed by clearing app storage or uninstalling the app.
- Automatic backups remain on the same device. Keep manual backup copies on a separate drive or trusted file location.
- jsPDF currently uses its built-in Helvetica font. Urdu/Arabic and complex-script output needs an embedded Unicode font to render correctly.
- This source project is Android-ready, but the APK must be built in an environment with Android Studio/SDK installed. No signed APK is included.

## Daily Reports

1. Open **Daily Reports** from the sidebar and choose the reporting date.
2. Select **Open day**. The page opens a saved day if one already exists, or starts a new empty day.
3. Enter one person’s name and report, then select **Save report**. Repeat as more reports arrive; saving an entry does not generate a PDF.
4. Close the app whenever needed. Reopen **Daily Reports** and open the saved day to continue.
5. When you have added all the reports you need, select **Generate combined PDF**. The PDF contains the saved entries for that day.
6. Edit saved entries and generate another PDF if you need an updated version. Earlier generated PDFs remain available in the day’s history.

There is no required employee directory or pending list in this workflow. The app saves the entries locally on the current device. Weekly and monthly reports include these saved entries as well as older saved daily reports.

## Verification status

- `npm run build` passed. Vite emitted a warning that the largest minified JavaScript chunk is about 591 kB.
- The production preview returned HTTP 200 for the updated app shell, hashed JavaScript/CSS, manifest, app icon and v5 service worker. Offline behavior in a real browser was not manually exercised.
- No automated test, lint, or type-check scripts are configured. Follow [DAILY_COLLECTION_MANUAL_TESTS.md](./DAILY_COLLECTION_MANUAL_TESTS.md) for the manual acceptance checks; those checks have not been run.
- `npm run android:sync`, `cd android && ./gradlew --no-daemon assembleDebug assembleRelease` passed with JDK 21 and Android SDK 35. The debug APK signature was verified; the release APK is unsigned. No Android device was attached, so installation and on-device behavior were not tested.

## GitHub Copilot review

The ZIP also includes `COPILOT_REVIEW_PROMPT.md`. Open it in Copilot Agent Mode after uploading the project to GitHub so Copilot can audit and improve the integrated collection feature, run the available checks, and report any remaining issues.

## GitHub Actions artifacts

The **Android Debug APK** workflow runs when changes are pushed to `main` or a `feature/**` branch, and can also be started manually from the Actions tab. It builds the Capacitor Android project and uploads two artifacts: `hr-daily-report-manager-debug-apk` (the installable debug APK) and `hr-daily-report-manager-web-build` (the built web app). Workflow artifacts are retained for 30 days. The debug APK is intended for testing and is not a signed Play Store release.
