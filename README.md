# ARK OS · Windows and Android 0.12.0

[Windows installer](https://github.com/yashmali03/Tracker/releases/download/v0.12.0/ARK-OS.msi) · [Android test APK](https://github.com/yashmali03/Tracker/releases/download/v0.12.0/mobile.apk) · [Release notes](https://github.com/yashmali03/Tracker/releases/tag/v0.12.0)

The shared React frontend now uses black, white and red, rounded cards, grayscale mountain artwork and a local Doto display font. The Android layout adds a bottom navigation bar. This independent project is inspired by Nothing OS.

## Scheduling

Windows and Android show local clock times in 12-hour format. Use the hour, minute and AM/PM controls to edit appointments and reminders. Quick capture accepts “Review proposal Friday at 2:00 PM” or “Review proposal Friday at 2pm”. Timers still show elapsed or remaining time. On a compact calendar, the number beneath each date counts its entries. Select a day for the full agenda.

## Sync anywhere with one scan

Back up your workspace and update both apps in place. Your phone can use mobile data from the very first scan. Keep the PC online and ARK OS unlocked until pairing finishes. No cloud account or WebDAV setup is needed.

1. In **Windows → Settings → Devices** leave **Sync anywhere** checked and choose **Pair phone**.
2. In **Android → More → Settings → Devices**, choose **Scan desktop QR**, scan once and confirm your PC. Wait for **Sync anywhere** on both devices.
3. Save edits before leaving. Your phone can use mobile data or any Wi-Fi with internet access. **Uploaded · waiting for PC** means the encrypted changes are online. Windows collects them when it is online with ARK OS running and unlocked. The next phone sync receives the result.

**Already paired?** Existing Sync anywhere connections carry over. To replace a Wi-Fi-only pairing without a shared network, finish any pending changes, disconnect on the phone, revoke it on the PC and scan a new Sync anywhere QR. The local records remain. If you are on the same Wi-Fi you can also select **Enable Sync anywhere** and let the phone sync once. Existing WebDAV pairs keep their selected provider.

**Privacy and availability.** With Sync anywhere selected, Windows and Android encrypt planner records, including notes and finances, before sending them to [ARK OS Sync](https://ark-sync-ym03.sparklingdune4.chatgpt.site) on ChatGPT Sites. The service stores two encrypted objects per pair and can observe traffic timing and size. Data may be metered. The 12 MiB payload limit applies in both directions. Android can delay background work. This personal preview has capacity for 32 pairs and no uptime guarantee. Keep independent backups.

For local-only operation on a shared private network uncheck **Sync anywhere** before generating the QR. To end a remote pairing, finish syncing, choose **Disconnect** on Android and **Revoke phone** on the online PC to delete both remote objects. If the phone is lost, revoke it from the PC. Re-pairing creates new keys. Previously downloaded local records cannot be remotely erased. WebDAV users must separately revoke their provider app password and delete remote copies.

## Pair an Android phone

1. Back up your PC workspace and fully quit the previous app, including the tray icon. Install 0.12.0 on both devices. Install the APK over the previous build without uninstalling to keep phone data and pairing. The Android preview requires Android 9 or later and a current Android System WebView. Set a separate four-digit PIN on the phone.
2. Open Settings → Devices on Windows and choose **Pair phone**. Sync anywhere requires internet access on each device. No local address, firewall change or shared network is needed. Keep the QR private. It expires after five minutes.
3. On Android open **More → Settings → Devices → Scan desktop QR**. Allow camera access, scan the displayed QR and confirm **Pair devices**. Leave both apps open until the PC responds. If interrupted after the PC has accepted the scan, revoke the incomplete pairing on the PC before generating a new code. For Wi-Fi-only pairing, uncheck **Sync anywhere** before generating the QR and choose a private address. Manual code entry is available for that mode. Keep TCP 48721 off the public internet.
4. Save changes and close editors. Close the Windows window to leave ARK OS running in the tray. Put the phone app in the background. Android requests a check after leaving and periodic checks about every 15 minutes. Android controls timing and can delay jobs. Turn off **Sync in the background** under Devices to opt out. While open, the phone checks every 45 seconds and offers **Sync now**. Resolve conflicts in Devices on the phone.
5. For immediate desktop updates keep the PC awake and reachable. After reboot, open ARK OS on the PC and unlock it. PC app lock, daily relock, sleep, Pause or Quit suspend desktop processing. The relay can still accept phone uploads. Force-stopping the Android app interrupts background work. Only local Wi-Fi sync needs **Connect address** after the PC address changes.
6. Use **Pause** or **Revoke phone** on the desktop to stop access. **Disconnect** on the phone removes its saved connection. Disconnecting keeps previously downloaded records. Use the same workspace when reconnecting. Pairing with another workspace could mix its records with your local data.

One phone per PC. New QR pairings default to Sync anywhere. Android launcher widgets are unavailable. File attachments, in-progress timers, PINs, preferences and revision history stay local. Embedded content inside a note is part of that record. Completed time logs may contain app names if you enabled tracking. Use the desktop for backups, file transfers and permanent deletion. See [Android build notes](mobile/README.md).

ARK OS is a local planner for Windows x64 and Android. This is a working preview with an incomplete feature set. See [implementation and test notes](STATUS.md) before using it for important records.

[Download the latest Windows installer](https://github.com/yashmali03/Tracker/releases/latest/download/ARK-OS.msi) · [Release history](https://github.com/yashmali03/Tracker/releases)

## Start your day

Choose **Daily brief** on the Command Center, or select **Open Daily brief on startup** in Settings. Pin up to three available tasks. Use **Focus** on a pinned task to begin a session. Low energy suggests shorter tasks and limits new picks to one. Vacation hides priority and attention panels for the day. The scratchpad opens a separate note each day. Resume work reopens the last existing record you visited.

- **Ask ARK** matches local keywords to saved records. Select a suggested question or enter a name. Free time reflects calendar events and executive meetings during your configured work hours. The list of work to delegate is a suggestion.
- **Rewind** shows recorded activity for a chosen year. Select a day and a period to prepare a review through that date. Save the draft in the editor. Time patterns group session minutes by start hour.
- **Library** creates editable drafts for life tracking, annual events, goals, reminders, habits and notes. **Connections** shows linked records and inferred matches by name or project. Select a node to explore from there.

Ctrl+Space opens quick capture in the application. Try “Review proposal Friday at 14:00”. Ctrl+K optionally searches file names and plain-text TXT, MD and CSV attachments up to 1 MiB. Focus can log application process names during an active session if enabled for that session. Counts are 15-second samples, skip Windows idle time after one minute and stay in local session notes. Window titles and keystrokes are excluded.

## Finding your tools

The compact sidebar keeps pinned modules and everyday tools visible. Choose the grid icon or the ARK logo for the full directory. Expand the sidebar to pin another module. Ctrl K searches records and opens commands. Choose **More views** for additional tabs, including completed tasks, calendar timelines and CEO registers. On a task, Details includes the deadline, estimate, priority and project. Schedule holds the scheduled date and start time. Saved task views live in Filters.

## CEO Office

Use More views for employees, appraisals, vendors, bottlenecks and opportunities. Use **1:1** on an employee to draft a weekly meeting. Mark a repeating meeting Held and save to create the next occurrence. Review decisions against expected and actual outcomes. The company health percentage weights active KPIs and objectives equally.

## Money outlook

Open **Budget → Outlook**. Select the ledger and currency first. Enter non-cash balances and outstanding obligations once. The estimate adds current ledger cash and assets, including receivables, then subtracts debts and payables. Balances are manual. Archive settled commitments. Never include cash already counted in the opening balance a second time.

The scenario covers 13 weeks from today, independent of the selected budget month. Only the Outlook register feeds future payments. Existing budget bills and future ledger entries are excluded. Review the purchase assumption and each week's changes before acting. Loan payments repeat until the entered end date without calculating interest. Client and department totals use actual cash entries. These planning estimates do not replace accounting statements.

## Executive registers

Use the briefcase in the sidebar or press Ctrl+K and choose Open CEO Office. The briefing collects overdue and upcoming reviews, assigned tasks, company cash flow, strategic objectives, key metrics, risk scores and decisions. Select a summary card to filter its register.

- Set an owner, due or review date, stage, next action, project and optional reminder. Use the arrow beside a record to draft an assigned task. Save the draft to place it in Tasks. Delegation lists tasks with an assignee. Names are local labels and do not send assignments.
- Record objectives and KPIs with current values, units, targets and a higher or lower success direction. Open an existing record for earlier saved values. Record decisions with options and rationale. Save meeting notes and use the calendar icon to draft an event. Linked drafts are independent after saving.
- Track stakeholders, initiatives, hiring stages and sales deals. Win probability weights open pipeline amounts for the reporting currency. A risk uses likelihood and impact from 1 to 5. The briefing flags a product of 15 or more.
- Select **Save board brief** to create an editable dated review in Review Center. This includes executive records, assigned tasks, projects and goals, with current company net activity and weighted pipeline. Review the contents before sharing. Nothing is sent automatically.

Under **CEO Office → More views → Delegation**, select Availability & workload. Choose a person with assigned tasks, set working days, available minutes and optional days off, then preview two weeks of changes. The preview reserves fixed work, respects project capacity and deadlines, and skips moving recurring work, reminders, timed tasks and dependency chains. Suggestions can move a task earlier. Only Apply dates changes the scheduled dates. Review the list of work that cannot fit.

## Budget

Choose the wallet in the sidebar. Select Personal or Company, a month and a three-letter currency code. The existing personal Life Tracker ledger and Personal budget share transactions. The Company ledger stays separate. The currency selector filters records and does not convert amounts.

1. Under Monthly plan, add an opening balance, expected income and expense category limits. Opening balances are entered per month. Copy last month brings forward missing income and expense plans only.
2. Use Income or Add expense for actuals. Match the expense category to a limit. Matching ignores case and surrounding spaces. Review overspending and unplanned categories in Overview. Search Transactions, mark cleared payments, edit entries and export the filtered ledger as CSV.
3. Under Bills & savings, set the first due date and optional last due date of monthly bills. A due date beyond month end moves to the last day. Use Record payment once per bill per month. It posts an expense on the due date. Entering a separate manual transaction does not mark a bill paid. Include recurring costs in spending limits. Savings goals are tracked manually outside the ledger.
4. Year & forecast shows the calendar year in the chosen currency. Select a month and adjust income and expense assumptions to model the closing balance. These controls do not save changes to the plan. The estimate assumes category limits are spent in full. All amounts use two decimal places.

### Import and reconcile a statement

Select the month, ledger and currency, then open **Transactions → Import statement**. Use a UTF-8 comma-separated file with Date, Description and Amount. Dates must be YYYY-MM-DD within the selected month. Use a dot for decimals, negative amounts for expenses and positive amounts for income. A Type column can also identify an Expense with a positive amount. Optional columns are Category, Account, Currency and Book. Import accepts up to 5,000 entries and 5 MB.

Review the preview before posting. Matching compares date, description, type, amount, account, ledger and currency. Two identical payments in a file count as two purchases. Pay particular attention to slightly different names or dates for manually posted bills. Under Reconcile month enter the net change for all accounts in the selected ledger and currency, mark transactions Cleared, then save a dated snapshot. Saved reports preserve the original totals and entries even if the live ledger changes.

These local planning tools have no bank sync, live collaboration, payroll processing or automated money movement.

## Start

**Upgrading from an earlier release** — Save your work, make a manual backup and quit the earlier build, including its tray icon, before running the MSI. The app takes a safety copy of databases using schema 2, 3 or 4 before migrating to schema 5. Use 0.5 or later after upgrading. Older builds cannot open the upgraded database.

**First login** — Enter your existing startup passphrase once if you used one. Choose and confirm four digits, including any leading zero. There is no default PIN or in-app reset for a forgotten PIN. Press Enter or the arrow to submit. The app asks on every launch, manual lock and local date change. Click the padlock in the toolbar to lock without closing. In Settings → Privacy & data, enter the current PIN and the new PIN twice to change it. Login history lists the first login time and successful unlock count for each day. Failed attempts do not count. Five consecutive wrong PINs trigger a 30-second delay that increases with additional failures.

ARK OS opens full screen. Press **F11** or click the diagonal-arrows control to switch between full screen and a normal window. Escape leaves full screen when no dialog is open. Alt F4 closes the app, or hides it if tray reminders are enabled. Click the ARK logo for a labeled list of modules.

Open **release/app/Ark.exe** with its neighboring files intact, or install **release/ARK-OS.msi** for your Windows user and launch ARK OS from Start. The package includes .NET and the web assets. Windows must already have the Microsoft Edge WebView2 Runtime. If provisioning an offline computer without it, install the Microsoft Evergreen Standalone x64 runtime first. The installer is unsigned.

A new workspace starts with an empty local database. No account is required. The relay is used only for Sync anywhere. Use the same Windows account to see your records. Only one instance runs in the current session.

1. Add a task on Command Center. In Tasks, a title ending in “tomorrow”, “today” or a valid YYYY-MM-DD sets an otherwise empty due date.
2. Create a project. In a task’s Details tab, select the project and optionally assign a person by name. Use Schedule for recurrence, Steps for checklists and splitting, Links for related records, and Files & history on saved records. Use the pin on a task row to put it in Primary focus.
3. Start a focus session, choose a duration and press Start. Exit keeps the session alive. Save session writes a time entry. Completing the task from Focus also saves elapsed time. Breaks and stopwatch entries have their own categories.
4. Add appointments from Calendar. Clicking a date shows its agenda below the grid. Clear the start time for an all-day event. Drag a single-day, nonrepeating task or event row to a date, or open the editor to change the date by keyboard.
5. Give notes, reviews and journal entries titles to enable autosave. The rich editor supports common Markdown typing shortcuts. To create a template, check **Keep as template**, save, then duplicate from Templates. Reopen a saved record to attach files or load a revision. Save a loaded revision to make it current.
6. Define a habit with a target and weekdays. Select a date to backfill. Set up separate numeric Life Trackers for expenses and income with your preferred currency as the unit. Numeric trackers add readings within a date. Other types retain the latest value, with individual entries shown underneath. Use Life Tracker → Ledger for individual expenses and income. Enter a three-letter currency code. Totals are separate by month and currency. No exchange rates are applied. Mark transactions as cleared and enter the statement’s net change in Reconcile monthly activity. The comparison figure is temporary.
7. Use Analytics to choose a date range, measure, chart type and optional project filter, or Review Center to write an editable snapshot. The snapshot contains current status and totals at the time you create it. Later edits to source records do not rewrite that text.
8. Customize the dashboard with the preset, order, width and visibility controls. Hover or keyboard-focus the sidebar pin controls in expanded mode to move modules to the top. Right-clicking a record opens its editor.

## Keyboard reference

| Shortcut | Action |
| --- | --- |
| F11 | Toggle full screen |
| Ctrl K | Search records and run commands |
| Up / Down, Enter | Navigate palette results and activate a result |
| Ctrl Shift Space | Quick capture. Change to J or Y or enable system-wide capture in Settings → Alerts & shortcuts |
| Ctrl Enter or Ctrl S | Save the active record |
| Escape | Close a dialog. Titled writing entries autosave, other dirty editors prompt |
| Tab / Shift Tab | Move between controls |
| Enter / Space | Activate a focused button |
| Ctrl B / Ctrl I | Bold or italic in the writing editor |
| Ctrl Z / Ctrl Y | Editor undo or redo |

Shortcuts are window-local unless you enable global capture. Windows and keyboard layouts may reserve a combination. Change the capture key under Settings if needed.

## Storage and recovery

**Recovery in 0.6** — Open Archive → Recycle bin to restore deleted records or review them for permanent deletion. The review threshold never triggers automatic deletion. Daily launch backups up to 128 MiB use Windows account protection (.winbak). You need the original Windows profile to recover them. Larger automatic backups and safety snapshots use ordinary SQLite. Keep a separate portable password-protected copy. Enable inactivity locking in Settings if needed.

Data is in `%LOCALAPPDATA%\ArkOS`. Use Settings → Privacy & data → Open data folder. The SQLite file, attachments, revisions, exported records and ordinary backups are unencrypted. The PIN locks the application. The separate access.sqlite file holds a salted PIN verifier, retry state and daily login history. Restoring a planner backup leaves this file unchanged. It does not protect files from a person or program using your Windows account. The verifier is separate from backups. Use a private Windows account and protect backup media.

- **Protected backup** in Settings → Privacy & data creates an encrypted .ark copy in Backups. Choose a separate 12–256 character password. Keep it somewhere safe. It cannot be recovered with your PIN. The protected copy supports databases up to 128 MiB. Copy the finished .ark file to separate media. To recover it on another PC, put it in that installation's Backups directory, reopen Settings and choose Restore from backups. Your local working database, temporary files and regular safety backups remain unencrypted. PIN settings and login history stay on this PC.
- **Back up now** in Settings creates a verified SQLite snapshot including records, preferences, revisions, attachments and timer state. Keep a copy of the completed backup file elsewhere. Never copy an open ark.sqlite by itself.
- After first initialization, opening an existing database creates one automatic backup per local day. Seven automatic copies rotate. Manual and pre-restore copies remain until explicitly removed from Backups. Check available disk space.
- **Restore** in Settings validates the chosen snapshot, makes a safety snapshot, replaces the database and reloads the UI. For a different machine, put a trusted version 2, 3, 4 or 5 ARK backup in its Backups directory and reopen Settings. Select a before-restore snapshot to undo a restore. Avoid overwriting existing backup filenames.
- Archive hides records from operational views. Restore individual records through Archive. Permanent deletion removes current data, revision history and attached files from the live database. Previous backups and exported files remain separate. SQLite deletion does not promise physical erasure.
- JSON export includes all current records including archived records, templates and private entries. Import skips existing IDs. It excludes preferences, timers, revision history and binary attachments. Use SQLite backups for full recovery. Markdown and CSV are readable exports. ICS supports local and IANA-zone events, date exceptions, interval and count rules, and weekly day selection. Calendar imports recognize embedded timezone definitions for otherwise unknown zones, additional timed starts and selected recurrence rules. Reimport offers to update events whose imported calendar fields changed. An accepted update can replace your local edits. There is no ongoing synchronization. Use only trusted import files. Imports are limited to 50 MB.

## Reminders

Choose a local reminder time in an editor. In-app alerts can be snoozed, dismissed or rescheduled. Reminders, confirmations and temporary messages appear inside ARK OS. When the app is hidden in the tray, reopen it to see pending reminders. Press Escape or choose Cancel to dismiss a confirmation. Windows still provides file selection and save dialogs. Quiet hours, Do Not Disturb and the focus screen suppress alerts. The application must be open. You may keep ARK OS running in the tray when the window closes. Double-click its tray icon to reopen. Right-click and choose Quit to fully exit. A fully exited app cannot deliver notifications. Overdue reminders surface on return. Optional idle pause reads only elapsed time since the last Windows input. It is off by default. A running stopwatch continues to count elapsed wall time across sleep and closure.

## Planning controls

- Tasks can have a scheduled date distinct from a deadline. Calendar drag changes a task's scheduled date. Use the editor to change its deadline. Subtasks & splitting creates one linked task per line. All open children must be complete before their parent. Saved filters retain tab, text, priority and project.
- Settings → General includes a daily warning and optional rollover. Carry-forward runs at startup and day change, moves only scheduled unfinished non-recurring tasks below High priority and respects the task limit. Setting the limit to zero disables it. Automation rules run in order when creating a task or on demand for matching open tasks.
- Tracker analytics offers line, bar or area charts. Goals may use manual progress, linked completed tasks, linked time in minutes, successful linked habit days or checked milestones. Completion remains explicit.
- For folders, enter a slash-separated path such as Work/Design in a note's notebook field. Use the Notes folder filter to move a whole folder. Markdown import inserts at the cursor. Image upload accepts PNG, WebP or JPEG up to 1.5 MB. To keep a binary file unchanged use Attachments on a saved record.
- Time zone selectors use IANA names. Calendar display converts timed events to the Windows local zone. Skip dates are entered in the series zone. All-day events stay attached to civil dates. Recurring edits affect the whole series. See STATUS.md for unsupported interchange patterns.

## Development

Use PowerShell on x64 Windows, Node.js 24 with npm, .NET 10 SDK and WebView2. Dependency restoration requires package access. The apps work offline. Device sync uses the hosted relay or a local network, depending on the pairing mode. Commands assume the repository root.

```powershell
npm.cmd ci
dotnet restore host
npm.cmd test
npm.cmd run build
dotnet run --project host
```

For browser-only UI work run `npm.cmd run dev`. Vite development uses isolated browser localStorage and omits desktop features. The production frontend requires the native host. Do not serve dist as a standalone application.

## Build and verify

```powershell
./build.ps1
$exe = (Resolve-Path './release/app/Ark.exe').Path
foreach ($mode in '--test','--smoke','--benchmark') {
  $result = Start-Process -FilePath $exe -ArgumentList $mode -WindowStyle Hidden -Wait -PassThru
  if ($result.ExitCode -ne 0) { throw "Failed $mode" }
}
```

Run these checks with ARK closed. Set the TZ environment variable to America/New_York to reproduce the frontend test environment. The script installs WiX 5.0.2 into .tools if needed, runs frontend checks and storage tests, publishes the app and creates an x64 per-user MSI. Run from a writable source folder. Native tests use temporary databases. Smoke testing creates dashboard.png, wide.png and smoke.log in the current folder and a temporary WebView profile. Benchmark results go to benchmark.log. The checks do not seed the real workspace.

Read [architecture](ARCHITECTURE.md) for persistence and calculation details and [status](STATUS.md) for the phase log and remaining work.

Run ./verify-package.ps1 after building to extract the MSI under .tools and compare every packaged file to release/app. This does not register or install the app.
