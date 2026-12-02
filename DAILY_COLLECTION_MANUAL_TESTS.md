# Daily Report Collection — Manual Verification Checklist

Use this checklist after installing dependencies and running the application.

1. Add at least three regular employees in **Daily Collections** and keep them Active.
2. Create a collection for a chosen date. Confirm all three appear as Pending.
3. Add a fourth employee as a one-day-only member. Confirm they appear as Pending and are not added to the regular directory.
4. Enter a report for one employee and save. Confirm the status becomes Received and the progress count updates.
5. Close the browser/app completely, reopen it, and open the same collection. Confirm the saved report and pending list remain.
6. Enter and save the remaining reports. Confirm the collection becomes Completed.
7. Generate a draft before all submissions in a separate test collection. Confirm the PDF says DRAFT — INCOMPLETE and lists pending names.
8. Confirm Finalize is disabled while any expected member is Pending.
9. Finalize a completed collection. Confirm the final PDF is generated and the collection becomes Finalized.
10. Reopen the finalized collection for revision. Confirm the earlier PDF version remains in the version list.
11. Edit a received report and save it again. Confirm Received remains set, the updated text appears, and only one submission exists for that member.
12. Remove a member after saving their report. Confirm the expected/pending counts recalculate, the directory record and submission remain, and the collection summary still includes the saved report.
13. Export a manual backup. Confirm it contains collections, members, submissions, PDF versions, and employee records.
14. Restore a version 1 backup created by the original app and confirm its reports and employees are restored without collection data being required.
15. Restore a version 2 backup in a test profile/device and confirm PDF versions/files and an unfinished collection resume with correct pending/received states.
16. Generate a weekly/monthly report and confirm submissions from collections appear grouped by employee/date, without duplicating matching legacy daily reports.
17. Deactivate a regular employee and create a new collection. Confirm the inactive employee is not prepopulated.
18. Upgrade a test IndexedDB database at schema version 3. Confirm existing reports remain and the collection/submission/PDF-version stores are added.
19. Build/deploy the PWA, load it once online, then open it offline. Confirm the current shell and hashed JS/CSS assets are served from the new cache version.
20. For Android, sync the built `dist/` assets to the Capacitor project and verify an installed APK opens collections and saved data in airplane mode.

Build/test note: these are manual acceptance steps. They are not claimed as executed merely by being included in this file.
