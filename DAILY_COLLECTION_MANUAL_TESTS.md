# Daily Reports — Manual Verification Checklist

Use this checklist after installing dependencies and running the application.

1. Open **Daily Reports**, choose a date, and select **Open day**. Confirm the page starts empty without a preloaded employee list or pending members.
2. Try to save with only a name or only a report. Confirm the app asks for both and does not create an entry.
3. Enter one person’s name and report, then select **Save report**. Confirm the saved entry appears in the list and no PDF is generated.
4. Add a second person and report. Confirm both entries remain visible and the PDF history is still empty until **Generate combined PDF** is selected.
5. Try adding the same name twice. Confirm the app asks you to edit the existing report instead of creating a duplicate.
6. Edit a saved report and save the changes. Confirm the updated name/text appears and only one entry remains for that person.
7. Close and reopen the app, open the same date, and confirm the saved reports are still there.
8. Select **Generate combined PDF**. Confirm the PDF contains every saved person/report and no pending-employee list.
9. Edit or add a report after generating a PDF. Confirm the previous PDF remains in history and a newly generated PDF has the updated content.
10. Open a different date and add a report. Confirm it is separate from the first day; return to the first date and confirm its entries remain.
11. Export a manual backup. Confirm it contains saved daily entries and generated PDF versions; restore it in a test profile and confirm the entries remain editable.
12. Restore a version 1 backup created by the original app and confirm its existing reports and employees are restored.
13. Generate a weekly/monthly report and confirm saved Daily Reports entries appear grouped by employee/date without duplicating matching legacy daily reports.
14. Upgrade a test IndexedDB database at schema version 3. Confirm existing reports remain and the collection/submission/PDF-version stores are added.
15. Build/deploy the PWA, load it once online, then open it offline. Confirm the current shell and hashed JS/CSS assets are served from the new cache version.
16. For Android, sync the built `dist/` assets and verify an installed APK can save and reopen entries in airplane mode.

Build/test note: these are manual acceptance steps. They are not claimed as executed merely by being included in this file.
