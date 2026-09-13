# Property owner refresh implementation plan

**Goal:** Refresh the current portfolio from the authorized latest Palace report and expose owner/status without losing history.

**Architecture:** Add nullable OwnerName and default-true IsActive to Property via idempotent startup SQL. Keep existing BillingPolicy, expose fields through DTOs, apply owner rules in the property controller, and filter operational property/task selection. Use a private one-off import with read-only preview and transactional verification.

**Tech Stack:** ASP.NET Core / EF Core / PostgreSQL, React / Ant Design, Python xlrd for legacy XLS extraction.

- [x] Add failing backend tests for active filtering, owner inheritance/propagation, backwards-compatible edits, inactive task rejection, and additive startup SQL.
- [x] Implement model, DTO, SQL, owner rules, active selection, and historical task access. Keep direct historical record APIs unchanged.
- [x] Add Owner and Status to the property list, status filter, owner search/edit, and property detail. Preserve existing columns and use the existing UI style.
- [x] Prepare a source-to-property mapping and owner-policy preview, verify unique matches and totals, and save a private snapshot before applying.
- [x] Run backend/frontend tests, lint/build, and independent code review. Integrate verified changes locally and confirm the running API.
- [x] Apply the authorized data refresh transactionally; verify all existing IDs, conditions, tasks, contacts and history are preserved, and current/inactive/new totals reconcile to the source.

Completed 2026-09-14: 216 existing properties enriched, six added, seven inactive; 222 active (52 six-month, 170 three-month). All 950 inspection records, 305 contacts and 20 tasks preserved byte-for-byte as database JSON rows. Private snapshot and source mapping are under `.runtime/property-refresh-20260914/`, excluded from git. Full owner names were taken from unambiguous active transfer notes for two source labels; no names were guessed.

Validation: backend 86/86 tests passed (including merged checkout), frontend 22/22 passed, lint and production build passed. Independent review findings addressed. Running API counts reconciled, browser verified owner search, six-month labels, inactive filtering and edit status without saving test edits. Public application responds HTTP 200.
