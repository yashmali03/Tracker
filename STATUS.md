# ARK OS · Windows and Android 0.12.0

The shared layout now keeps filters and actions readable on small screens. Compact months show entry counts and the selected day's agenda. Task lists separate the title from the due date, and linked tasks expand in groups. Archive no longer shows reminder filters. Schedule, Budget, CEO Office, Focus, analytics, settings and editor controls adapt to narrower screens.

Time entry, clock labels and timestamps use AM/PM. Quick capture accepts both AM/PM and existing 24-hour input. Stored schedules, sync payloads, calendar exchange and timer durations retain their existing formats.

Verified 118 automated cases, interrupted-write recovery, native Windows smoke tests at 100%, 150% and 200% text scale, 513 MSI files, APK signing and 28 bundled web assets, Windows and Android packet interoperability and the simulated mobile pairing and sync workflow. Checked 20 modules with synthetic history at 320, 393, 900 and 1440 CSS pixels. None showed page-level horizontal overflow. On the 320-pixel mobile simulation, saving and reopening a task preserved its 12:05 AM start and 12:45 PM reminder. The Android preview has not been verified on a physical Nothing Phone (2). The Windows installer is unsigned.

## Windows and Android 0.11.0

Sync anywhere supports the initial QR scan over mobile data or a separate network. No local IP, port setup or WebDAV is needed. Keep both apps unlocked and online for the first exchange. Existing pairings stay configured. The local-only option still uses Wi-Fi.

Verified 112 automated cases, interrupted-write recovery, live remote pairing with synthetic data, expiry, cancellation, rejection of a replayed claim, Java/.NET invitation and packet interoperability, Android signature and bundled assets, desktop smoke and benchmark checks. Android testing used a simulated camera and a JVM. A physical phone on cellular data remains unverified. The Windows MSI is unsigned.

The personal relay has a 32-namespace limit. A remote pairing temporarily needs a slot for the invitation as well as the permanent pair. Interrupted connections may prevent temporary storage cleanup. If a connection fails after the desktop accepts the phone and before the phone confirms, revoke the incomplete connection on Windows and scan a fresh code.

## Earlier release · Windows and Android 0.10.0

- New QR pairs automatically receive encrypted relay credentials. Existing Wi-Fi pairs can enable Sync anywhere on Windows. Local-only and advanced WebDAV modes remain available.
- The published relay accepts encrypted phone uploads while the PC is offline. Windows merges them after it wakes and ARK OS unlocks. The phone receives the acknowledgement on a later check.
- Verified live synthetic Windows upload, read, conditional download, wrong-key isolation and deletion. Checked Java/.NET packet interoperability, simulated mobile QR scanning and pending upload UI, 111 automated tests, interrupted write recovery and native pairing with simulated relay storage.
- Physical Android camera, cellular delivery and OS scheduling still require handset testing. The Windows installer is unsigned. See [setup and limitations](README.md) for storage, transfer limits and deletion.

## Earlier release · Windows and Android 0.9.0

- Optional encrypted WebDAV sync supports phone uploads over mobile data while Windows is offline. Bring your own folder and pair locally once. See [setup and revocation](README.md).
- GSAP transitions for views, panels, dialogs, feedback and controls respect reduced motion. The compact Settings button retains a square target.
- Tested 111 automated cases, SQLite recovery, Windows native storage, WebView2 smoke and benchmarks, simulated folder catch-up and corruption, Java/.NET packet interoperability, simulated phone QR pairing and pending upload UI. Checked compact Settings geometry at 100%, 150% and 200% text scale.
- The installer is unsigned. A real WebDAV provider, physical Android camera, cellular service and background job timing still need end-to-end testing. Windows must wake and unlock to merge uploads. Attachments remain local. Keep backups.

## Earlier release · Windows and Android 0.8.0

Pair by scanning a five-minute desktop QR code and confirming the PC address. Manual pairing remains available. See [setup](README.md) for upgrades, connection requirements and troubleshooting.

Closing the paired Windows window keeps the listener in the tray. Android requests Wi-Fi sync after leaving the app with edits saved and periodically about every 15 minutes. Android can delay jobs. Keep the PC app running and unlocked on an awake PC. Unlock again after daily lock or restart. No cloud relay. Attachments stay local.

Verified 111 automated tests, interrupted write recovery, simulated QR camera capture and phone exchange, Windows tray TLS pairing and sync on loopback, native smoke and benchmark runs, MSI contents and APK signature. A physical Android camera, scheduled jobs on a handset and cross-device Wi-Fi still need testing. The Windows installer is unsigned.

## Earlier release · Android 0.7.1 and Windows 0.7.0

## Android update 0.7.1

- A native FrameLayout reserves space for system bars, camera cutouts and the keyboard outside the WebView on Android 11 and newer. Earlier Android versions retain the system layout. Android Back handles open dialogs before leaving a page.
- A shorter phone header, tappable daily metrics, compact focus controls and simplified schedule bring today's tasks closer to the top. Tap the clock to open Daily brief. More puts Settings and Customize first.
- Same signing certificate, package and sync protocol as 0.7.0. Verified version code 701, signature and 26 APK assets. All 98 frontend tests passed. The browser preview with a simulated bridge covered five portrait widths, landscape, navigation, capture, pairing and exchange. Physical system bars, keyboard and upgrade behavior on the Nothing Phone (2) require device confirmation.

## Changes and verification in 0.7.0

- Shared monochrome interface with red accents and Doto typography, responsive navigation and Android app shell. Desktop schema stays at 5. Android storage uses a separate SQLite database and PIN.
- Opt-in one-phone local sync with expiring code, certificate pinning, saved connection, manual and foreground polling, pause, revocation, change comparison and user-reviewed conflicts. See README for pairing and ARCHITECTURE for limits.
- 98 tests across eight frontend suites passed. TypeScript, Vite, interrupted-write recovery and native storage checks passed. The WebView2 smoke run included PIN, CRUD, settings, dashboard overflow at 100%, 150% and 200%, encrypted loopback pairing, incorrect code, replay rejection, token rejection, reconnect, push, pull and revocation. A local benchmark inserted 17,525 records in 5,597 ms and read them in 77 ms.
- Verified all 511 MSI payload files and all 26 web assets in the APK. Android build tools verified the preview signing certificate and package metadata. The simulated mobile bridge test covered PIN setup, capture, task list, budget, pairing and two-way exchange. Home passed layout checks at 360, 393 and 412 CSS pixels.
- No device or accelerated Android emulator was available. Physical Nothing Phone (2) installation, actual Android-to-Windows Wi-Fi interoperability, lifecycle, firewall behavior, high-volume sync and Android accessibility remain unverified. The APK is for testing. The Windows installer remains unsigned. Clean-machine installation, upgrade and uninstall testing are still open.
- Earlier roadmap items remain open where not superseded below. This version introduces a shared web UI inside native shells. A hosted website, cloud synchronization, biometric login and full database encryption are outside this preview.

# Earlier release · 0.6.0

## Changes in 0.6.0

- Seven directory groups, customizable launch page and daily priorities. Daily brief combines meetings, calendar gaps, commitments, ledger totals, low-energy and vacation modes. Rewind uses local dates and prepares daily through annual review drafts. Ask ARK uses keyword routes, record search and deterministic summaries. The graph shows up to eight neighbors at once. Life and knowledge templates reuse the existing editors.
- CEO Office adds people, appraisals, vendor and opportunity registers, bottlenecks, outcomes, team target ratios, recurring meetings and linked follow-ups. Founder dependency uses unassigned high-priority work as a proxy. Local assignment records do not notify recipients.
- Outlook adds manual balance and liability tracking, investment cost comparisons, funds, recurring obligations, purchase and runway scenarios, 13-week cash projections and account/client/department net activity. It excludes regular monthly bills, future ledger items and currency conversions from the projection. Use the register only once per commitment.
- In-app Ctrl+Space, weekday and time parsing, recurring checklist reset, editable daily scratchpad, focus sampling by opt-in session, sampled context switches, saved versus estimated time, plain-text attachment search and a recycle bin. Bin review dates are configurable. Permanent deletion requires a separate action.
- Windows account protection for daily launch snapshots up to 128 MiB, backup verification, optional idle lock and previous PIN lockout. Larger daily copies, manual SQLite backups, safety snapshots and the live database remain unencrypted. Temporary SQLite files are briefly written during backup and restore. The database remains at schema 5.

## Open roadmap work

- Live database and attachment encryption, a private-record vault with key recovery, Windows Hello, signed builds, a validated update path and isolated installation, upgrade and uninstall tests. The current PIN and Windows-bound backups have different scopes. Keep a portable copy.
- Offline model inference and voice transcription, general conversational retrieval, broad document indexing, universal undo, full workspace session restoration, automatic review scheduling, complete drag-to-calendar support and full calendar interoperability.
- Fully automated investment histories, loan amortization and statement cycles, accounting-grade financial reports, configurable company health weighting, advanced dependency analysis, automated meeting preparation and deeper employee, health and travel workflows. Life presets are starting templates. The activity map uses original event dates, current records and scheduled executive dates, not a permanent audit history.
- Accessibility and physical high-DPI validation, sustained app-name sampling and shortcut conflict testing, long-running performance, and the remaining platform limitations below.

## Earlier release · 0.5.0

The Windows build opens full screen and now requires a four-digit PIN. Save a manual backup in your existing app and quit it completely before upgrading. Never open the migrated database with an older build. This release has outstanding validation and feature gaps, detailed below.

## Changes in 0.5.0

- Preserved the original theme colors, selected accent, PIN screen and mountain artwork. The compact sidebar shows core tools, pins and the current module. The directory groups the remaining tools by purpose. More views expands long lists of tabs. Task filters, backup history and chart settings have less visual clutter. Main changes are in main.tsx, ui.tsx, layout.css, TaskTools.tsx, Editor.tsx, Settings.tsx and Office.tsx.
- Store.cs and migration 005.sql separate repeated rich revision content from history references. Previous databases receive a pre-upgrade snapshot. ProtectedCopy.cs and ProtectedBackup.tsx add optional password-protected planner copies. Live and ordinary backups remain unencrypted. Crossing the 128 MiB protected-copy limit requires an ordinary backup and separate storage protection.
- Statement.tsx and Budget.tsx import monthly CSV statements, preview unmatched entries and retain reconciliation snapshots. Matching is based on transaction fields. Different wording or posting dates may create apparent duplicates that require manual review.
- Capacity.tsx provides working days, daily budgets, dates off and a two-week preview for an assignee. Applying proposed dates updates tasks in a single batch. It uses a deadline-first heuristic that reserves fixed work and checks daily project capacity. It does not model hourly availability or optimize a whole team simultaneously.
- Calendar handling in model.ts and transfer.ts adds multiple start times, embedded custom zones when Intl cannot resolve a zone, elapsed durations over DST changes, cached projections and optional updates on reimport. Complex recurring exceptions, time ambiguity, arbitrary recurrence sets, and full RFC compatibility remain open.
- Rules.tsx and Report.tsx add more field comparisons, six activity measures, chart grouping by day, week and month, and saved chart definitions. These are local, structured settings.

## What's new in 0.4.0

- Office.tsx, BusinessEditor.tsx and business.ts add executive briefing, objectives, KPIs, decisions, meetings, risk assessment, sales pipeline, stakeholders, initiatives, hiring, delegated tasks, calendar and follow-up drafts, and editable board briefs. Prior values appear in change history.
- Budget.tsx, Ledger.tsx, Editor.tsx and business.css add separate company and personal views, monthly limits and income plans, ledger filtering, account fields, bill payment records, savings goals, cash-flow scenarios and annual charts. Existing unclassified transactions appear in Personal.
- Store.cs, store.ts, main.tsx, model.ts, Workspace.tsx and transfer.ts connect the new records to search, storage, import and export, settings backups, command palette and navigation. No schema change is required for 0.3 users.
- Tests in tests/business.test.tsx and host/Smoke.cs cover the added workflows. The tools operate locally. Names do not grant access or deliver assignments. A board brief can contain confidential notes. Review it before sharing. The planner uses two-decimal currencies without conversion, manual opening balances and explicit payment posting. It does not provide bank or CRM synchronization, a shared approval service or statutory accounting.

## What's new in 0.3.1

- Feedback.tsx and feedback.css provide app-owned confirmations, validation messages and dismissible toasts. Confirmations focus Cancel and automatically cancel on lock. Delete identifies the record and explains which data will be removed.
- Replaced browser prompts for record editing, import, restore, bulk updates, rule application, folder moves, attachments, ledger and tracker changes. An unsaved editor now asks for confirmation in ARK OS when quitting. Program.cs disables default WebView script dialogs. ArkNotice.cs provides a local fallback for startup errors and older passphrases.
- Reminders.tsx displays reminders in ARK OS only. Tray mode keeps the app running quietly. Open the window to see pending alerts. Operating-system file pickers and installer dialogs remain native.

## What's new in 0.3.0

- host/DailyAccess.cs, AccessChecks.cs, Program.cs, src/Startup.tsx, Desktop.tsx, store.ts, Settings.tsx, pin.css and main.tsx implement enrollment, daily login history, launch and date-change locks, manual locking, PIN changes and increasing retry delays. The first successful access on each local day creates one record. Later unlocks update that record. The host denies planner calls while locked. Login state is separate from planner backups. Anyone with filesystem access can still read unencrypted files.
- EditorTabs.tsx, Editor.tsx and polish.css replace the task disclosure list with keyboard-accessible Details, Schedule, Steps, Links and Files & history sections. The last section appears on saved records. Shared tabs, inputs, action buttons, focus styles and expandable panels apply across the app. SearchHit.tsx adds highlighted content snippets. The editor keeps actions visible while fields scroll.
- host/004.sql and Store.cs separate current and historical rich documents from record metadata. Notes, reviews and journals load formatted content on demand. Queries for revision history and full JSON and Markdown exports reconstruct it.
- model.ts, transfer.ts, Overview.tsx, Workspace.tsx, Timeline.tsx and Report.tsx split overnight event minutes across local dates and extend calendar interchange. Project capacity, per-person daily estimates, manual ledger clearing, statement net-change comparison, assignee rules and activity charts by measure and project are available in Workspace.tsx, Ledger.tsx, Rules.tsx and Report.tsx.

## Phase 1 · Desktop and storage

- Changed host/ArkWindow.cs, Program.cs, Store.cs, Checks.cs, 003.sql, src/main.tsx, Desktop.tsx, mint.css, Overview.tsx and Dashboard.tsx. The app opens borderless on the current monitor. F11 toggles window mode, Escape dismisses dialogs first, and the toolbar restores the title bar. The ARK symbol opens the labeled module grid.
- Charcoal and mint surfaces, locally bundled Manrope, new sizing, a compact rail, live clock, one-click timer, measured daily progress, weekly scheduling and named layouts replace the previous dashboard. The mountain scene is a local SVG. No sample activity is included.
- Version 3 moves per-date tracking values to SQLite tracking rows. Additional note and subtask relationships use indexed links. The old schema is backed up and upgraded automatically.
- Native checks construct a schema 2 database, migrate it, restore a schema 2 backup, then verify current backups, attachment recovery, double restore, failed-batch rollback, index updates, duplicate writes, startup lock and database reopen. Tests use disposable data.
- Checks.cs also migrates a schema 3 note and its earlier revision, tests metadata-only saves and verifies deletion. Remaining work includes a non-Windows host, full normalization of record metadata and further profiling at larger scales. Text and tracker data still load into memory. This build uses .NET 10 and WebView2, not Tauri.

## Phase 2 · Tasks, schedule and capture

- Changed model.ts, transfer.ts, ui.tsx, Editor.tsx, TaskTools.tsx, Capture.tsx, LongList.tsx, Timeline.tsx and Workspace.tsx. Added distinct scheduled dates, nested parent links, task splitting, stored filters, overdue warnings, daily limit prompts, opt-in rollover, title highlights, fast capture, virtual scrolling and accessible paging.
- Timed events retain IANA zones and display local starts. Date exceptions, count limits and weekly weekday sets augment recurrence. Basic ICS round trips cover TZID, EXDATE, BYDAY, COUNT and all-day dates. Calendar smoke checks cover creation and timeline navigation.
- Imports retain UIDs, same-time RDATE, date-level detached overrides, selected monthly BYSETPOS patterns, alarms and X-properties. Reimport skips matching event identities. Alarms are retained for interchange. Use ARK reminders for live alerts. Full RFC 5545 support, all timezone edge cases and sustained high-volume series testing remain open. Calendar updates are manual. Test against your calendar provider before relying on round trips.

## Phase 3 · Planning and execution

- Changed planning.ts, Focus.tsx, Desktop.tsx, Settings.tsx, Report.tsx and Workspace.tsx. Added goal totals from tasks, habit check-ins, milestones and minutes, project workload over seven days, habit grace rules, opt-in idle pause and day-boundary splits for newly recorded sessions. Break completion can trigger a generic alert.
- Automated coverage includes paused segments, local midnight, habit rest days and grace, goal exclusions, rollovers, linked projects, and a desktop stopwatch session saved to Time Tracker.
- Session splitting relies on the system clock. Previous-version timers lack pause histories. Automatic goal completion is intentionally separate from tracking progress. The workload chart is an estimate from recorded task effort. Project capacity is a daily minute budget. Assignees remain local labels. No shared accounts or automatic background scheduling are provided. Earlier completion and timer state cannot always be reconstructed.

## Phase 4 · Notes and personal tracking

- Changed Editor.tsx, Folders.tsx, LinkField.tsx, Ledger.tsx, planning.ts, model.ts, Workspace.tsx and transfer.ts. Added local inline images, editable tables, Markdown insertion and export, slash-separated notebook folders with bulk moves, multiple related notes, journal prompts, multiple readings per date and a personal income/expense ledger. Currency totals remain separate. INR is the initial editable currency.
- Tests cover malformed nested content, bad tracker structures, signed ledger values, multiple readings, missing versus zero, autosave and reload, table insertion, journal prompts, habit check-in and navigation to the ledger.
- Markdown support uses Tiptap's conversion rules and does not guarantee lossless HTML, extensions or third-party embeds. Folder paths are derived from notes. The ledger supports manual reconciliation for one month and currency. Use Budget for statement imports and historic reconciliation snapshots. Bank connectivity is unavailable. The PIN is an application lock. Working files and ordinary backups are unencrypted.

## Phase 5 · Insights and automation

- Changed Rules.tsx, Reminders.tsx, Desktop.tsx, ArkWindow.cs, Report.tsx, Settings.tsx and Dashboard.tsx. Added ordered task rules, tracker chart choices, named dashboard layouts, opt-in Windows capture shortcuts, optional background tray operation and timestamp-based idle detection.
- Tests cover rule precedence and opt-outs, tracker math, custom layouts through the existing preferences mechanism and navigation to settings sections. Tray behavior under different policies and global shortcut collisions require broader interactive validation.
- Rules support text conditions and priority, assignee, project or stage assignments. Charts support numeric trackers and activity measures. There is no general-purpose scripting engine, arbitrary chart query builder, AI model runtime or service that runs after fully quitting. AI was optional in the original brief. Background reminders require the process to remain running.

## Phase 6 · Validation and delivery

- Files include tests/core.test.tsx, tests/upgrade.test.tsx, host/Smoke.cs, Benchmark.cs, Checks.cs, installer.wxs, build.ps1, verify-package.ps1, README.md and ARCHITECTURE.md.
- The frontend suite passed 68 tests across six files including tests/release.test.tsx and tests/feedback.test.tsx with TZ set to America/New_York. TypeScript and production bundling passed. Vite reports size warnings for the main bundle and the lazily loaded writing editor.
- The desktop test checks the native full-screen bounds, visible exit control, F11 and Escape handling, 1366 × 768, 1720 × 960 and 880 × 640 test windows, text scaling at 100%, 150% and 200%, theme persistence, quick capture, command palette, calendar, writing, tasks, sessions, tracker, journal, backup and navigation. Key events are dispatched by the test harness. Text scaling checks measure horizontal overflow on Command Center, not every view or Windows DPI combination.
- The benchmark uses 10,000 tasks, 5,000 notes, 2,000 events, 500 projects and 25 habits with three years of daily values. See the release checks below. Database measurements exclude UI layout, startup and rendering.
- tests/durability.mjs opens the real migrations in a disposable SQLite database, interrupts a WAL writer with pending changes and checks integrity, the search index and rollback. This passed. It does not simulate physical power loss. Automated axe checks cover the editor tab and checklist fixture with color contrast excluded. The desktop test includes a blocked external fetch through the document policy. A full traffic audit of the runtime is outstanding.
- Remaining production checks include clean-machine offline install, real upgrade and uninstall, WebView2 provisioning on bare Windows images, manual screen-reader and high-DPI testing, tray behavior and shortcut conflicts, sustained performance and trusted signing. No trusted code-signing certificate was available. The installer was not run over the current installation.

### Release checks · 0.6.0

- All 84 frontend tests passed across seven suites, including 16 new cases for forecasts, ledger separation, recurring tasks and meetings, prioritization, time parsing, activity history and connections. TypeScript, Vite, interrupted SQLite write recovery, native storage tests and desktop smoke tests passed. Vite reports large bundles for the main application and editor.
- Tested Windows-bound backup creation, verification and restoration with disposable data, plus plain-text attachment lookup. WebView2 covered Daily brief, Ask ARK, Rewind, templates, Connections, Outlook asset creation and recovery from the recycle bin alongside existing workflows. The dashboard had zero horizontal overflow at 100%, 150% and 200% zoom.
- One synthetic local run inserted 17,525 records in 6,583 ms, read them in 78 ms and returned 34 full-text results in 20 ms. With 100 additional 64 KiB notes, the read took 58 ms and the working set was 193 MiB. These are sample results.
- Checked the per-user MSI version and verified SHA-256 matches for all 511 extracted files against the release build. This did not install the MSI over an existing workspace.

### Previous release checks · 0.5.0

- All 68 frontend tests, the TypeScript and Vite build, interrupted SQLite write recovery, native checks and WebView2 smoke tests passed. Coverage includes schema upgrades, protected backup recovery, incorrect passwords, PIN access, in-app dialogs, navigation across 15 pages and dashboard layout at 100%, 150% and 200% zoom.
- One local benchmark inserted 17,525 synthetic records in 9,006 ms, read them in 109 ms and returned 34 full-text matches in 30 ms. With another 100 notes of 64 KiB each, the read took 97 ms and the working set was 192 MiB.
- Verified MSI version 0.5.0 and compared all 508 extracted files against the release build. Clean-machine installation, upgrade and removal still require testing.

### Previous release checks · 0.4.0

All three native checks returned exit code 0 against release/app/Ark.exe version 0.4.0. PIN checks covered invalid lengths, leading zeros, failed attempts, retry delay, duplicate enrollment, current-PIN verification, PIN change, local year rollover, restart and single-row daily accounting. The WebView test also changed the PIN in Settings and used the new value after reloading.

The 0.4 desktop workflow saved a measurable objective and a high risk, created a company budget and transaction, checked 5% utilization and personal isolation, navigated spending and forecasts, and saved a board brief. The 13 business tests also cover payment cancellation and posting, currency boundaries, copying plans, calendar drafts and sales probabilities.

The desktop test opened the new deletion dialog, verified Cancel had focus, cancelled deletion and quitting, checked that a draft survived, deleted the disposable task and dismissed its in-app toast. Frontend checks covered Escape, return focus, duplicate dialogs, locking and validation messages.

Command Center had no horizontal overflow at the three tested scales. A small navigation sample measured a 17 ms average frame interval over 180 frames and a 23 ms mean time to a second animation callback after 13 clicks. These measurements exclude full data rendering under heavy load. The synthetic database benchmark inserted 17,525 records in 7,762 ms, read them in 85 ms and returned 34 search results in 23 ms. WiX extraction and SHA-256 comparison verified all 508 packaged files against release/app.
