# Schedora Development Guide

This guide captures the current project conventions so future changes can land without rediscovering the same edges.

## Architecture

- `Backend/` is an ASP.NET Core Web API on .NET 9.
- `Frontend/` is a React 19 + TypeScript + Vite application.
- `Frontend` builds into `Backend/wwwroot`, and the backend serves the built SPA in single-entrypoint mode.
- PostgreSQL is the production database. Some tables are maintained through startup SQL because the deployed database may need incremental repair without running EF migrations manually.

## Local Run Modes

### Backend plus built frontend

```bash
cd Frontend
npm install
npm run build

cd ../Backend
dotnet restore
dotnet run --launch-profile http
```

Open `http://localhost:5097`.

### Vite development

```bash
cd Backend
dotnet watch run --launch-profile http
```

```bash
cd Frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Required Checks

Run all checks before pushing:

```bash
dotnet test Backend.Tests/Backend.Tests.csproj
cd Frontend
npm audit --audit-level=moderate
npm run test
npm run lint
npm run build
cd ..
./scripts/e2e.sh
```

Notes:

- `scripts/e2e.sh` walks through the daily work (add, schedule, report, finish, history, delete, tenant import) in a browser, against a real backend and a real PostgreSQL database that it creates in a temporary folder and removes afterwards. It needs PostgreSQL's server programs (`brew install postgresql@16`) and a browser (`npx playwright install chromium`, once). It never reads `appsettings.local.json` or contacts the live database, Google or the AI provider.
- The page layout is known only to `Frontend/e2e/app.ts` and the labels used in the tests. After a redesign, fix those rather than the checks on saved data.
- A list, calendar or window must not move while it can be clicked: a click that starts on one place and ends on another is lost, and the form then saves without the choice. `popupContainer.ts` keeps lists inside their window, `popup-appear` in `App.css` lets them fade in without growing, and `e2e/forms.e2e.ts` checks both.
- `npm run build` updates `Backend/wwwroot`.
- Vite may warn that the main chunk is larger than 500 kB. That is currently expected and does not fail the build.

## Authentication and Browser Security

- `Jwt:Secret` is validated at startup and must contain at least 32 characters.
- `Jwt:ExpiryHours` defaults to 24 and must be greater than 0 and no more than 720.
- The login endpoint permits five attempts per source address per minute and returns HTTP 429 with `Retry-After: 60` when the limit is exceeded.
- Protected API requests use bearer tokens. A 401 response clears the browser session and returns the user to login.
- The backend applies `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and `Content-Security-Policy` headers to application responses, including errors. API replies are sent with `no-store`.
- The content security policy allows scripts, fonts and requests from this site only. When the frontend needs something from another host, add that host in `Backend/Security/SecurityHeadersMiddleware.cs`. The Vite dev server does not send these headers, so check the built site too.
- Do not log tenant contact details, addresses, notes, typed usernames, or whole AI provider replies.

## Database Startup Conventions

`Backend/Program.cs` runs database startup SQL after confirming the database connection.

Use startup SQL for small additive compatibility changes that must be safe against an existing production database, for example:

- `CREATE TABLE IF NOT EXISTS`
- `CREATE INDEX IF NOT EXISTS`
- `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
- sequence synchronization for identity columns

Add every new table to `RowLevelSecuritySql` too; a test checks this.

Keep startup SQL idempotent. It must be safe to run on every boot.

EF migrations still exist in `Backend/Migrations`. When changing EF model shape, check whether the production deployment path expects a migration, startup SQL, or both.

## Tenant Contacts

Tenant contacts are child records under `Property`.

Core backend files:

- `Backend/Models/Entities.cs`
- `Backend/Data/AppDbContext.cs`
- `Backend/Data/DatabaseStartupSql.cs`
- `Backend/Services/TenantContactImportService.cs`
- `Backend/Controllers/TenantContactsController.cs`
- `Backend/Models/DTOs/TenantContactDtos.cs`

Core frontend files:

- `Frontend/src/pages/TenantContactsPage.tsx`
- `Frontend/src/pages/PropertyDetailsPage.tsx`
- `Frontend/src/pages/PropertiesPage.tsx`
- `Frontend/src/types/api.ts`
- `Frontend/src/config/api.ts`

Import rules:

- Import only Palace CSV files with a `Property Address Full` header.
- Match to `Properties` by normalized exact address.
- Do not fuzzy-match addresses automatically. Similar unit numbers can be different properties.
- Supported email columns are `Tenant Group Email`, `Tenant Email 1`, and `Email`.
- Supported lease-end column is `Tenant Group Lease Date Ended`.
- Skip rows with no phone and no email.
- Deduplicate exact repeated contacts for the same property, phone, email, and lease-end value.
- `Tenant Full Name`, if the file has it, says whose contact a row is. Rows that differ only in that name become one contact with all the names.
- Link a contact to a tenancy only when its names are, apart from capitals and spaces, on exactly one active tenancy of the property. Never guess: without a match `TenancyId` stays empty.
- A tenant set by a person (`IsTenantChosen`) is carried over to the row with the same phone or email and wins over the file. `preview` lists in `lostTenants` those that no row takes over.
- `preview` must not write to the database.
- `import` replaces contacts only for properties matched in the uploaded CSV.

Useful endpoints:

- `GET /api/tenantcontacts`
- `GET /api/tenantcontacts/property/{propertyId}`
- `POST /api/tenantcontacts/preview`
- `POST /api/tenantcontacts/import`
- `PUT /api/tenantcontacts/{id}/tenant`: whose contact it is, `tenancyId` and `tenantName`, both can be null

`tenant`, `tenancyId` and `hasLeft` in the answers are worked out by `ContactTenants.Resolve`: after a renewal with the same tenants they are those of the new tenancy, and `hasLeft` is true once the tenancy has ended.

## Property Information Page

Property owner and portfolio status are stored as `OwnerName` and `IsActive`. The additive columns are maintained by `PropertiesTableSql` on startup. Existing fields, contacts and inspection records remain intact when a property becomes inactive.

- `GET /api/properties` returns active properties. Use `includeInactive=true` for the portfolio status filter. Individual property endpoints remain available for inactive IDs.
- The property list preserves its existing columns and adds Owner and Status, with address/owner search.
- Same-owner active properties share `BillingPolicy`. New/transferred properties inherit the active owner's policy; transfer to an unknown owner defaults to three months. Editing an active property's policy applies to the owner's other active properties. Owner comparison ignores case and repeated whitespace, not punctuation or partial names.
- Operational task lists and AI property suggestions exclude inactive properties. `GET /api/inspectiontasks?includeInactive=true` supports archived property details. New task creation/reassignment rejects inactive properties. Existing schedules, recorded charges and history are preserved.
- The September 2026 Palace portfolio refresh excludes rent, system accounting rows and the inactive transfer duplicate. Source reports and import snapshots belong in private local storage, never git. Use full owner names only when unambiguously supplied in active transfer notes; otherwise retain the source label without guessing legal names.

Each property has a dedicated information page at:

```text
/properties/:id
```

It currently shows:

- property basics
- tenant contacts
- open tasks
- inspection records

Use this page as the place to add future per-property information rather than overloading the global property table.

## Property Hub

Buildings, room details and tenancies: see `docs/PROPERTY_HUB.md` for the tables, the API and the rules.

## Inspection Notes

Inspection task notes no longer have the old 500-character validation limit. Keep long rough notes supported in:

- `InspectionTask`
- `InspectionTaskCreateDto`
- `InspectionTaskUpdateDto`
- frontend Inspect and Tasks flows

The Inspect page can complete a task in place through the existing inspection task completion API.

Inspect page drafts:

- Tenant and landlord notes, plus the last AI result, are autosaved per user and task in browser storage (`Frontend/src/utils/inspectDraft.ts`). They do not reach the server or other devices, and are cleared when the task is completed there.
- The task's own notes are shown read-only. "保存检查记录" replaces them with the English General text.

## AI Inspection Wording

`AiInspectionPromptBuilder` controls the model prompt for inspection note polishing.

The `englishGeneralText` output is plain text and starts with `General Notes`.

- Routine and move-out: Overall Presentation, Tenant Care, Maintenance, Risk Areas, Assessment.
- Move-in: Overall Presentation, Tenant Care, Move-in Checks & Observations (fixed eight-item checklist), Assessment.

When `tenantNotes` or `landlordNotes` is sent, each recipient text uses only its own box; a blank box returns an empty text. Requests with only `notes` (including the MCP tool) let the model classify the findings.

Update `Backend.Tests/AiInspectionPromptBuilderTests.cs` when changing this contract.

## Git Workflow

Default branch naming for Codex work:

```text
codex/<short-description>
```

Before committing:

1. Review `git status --short`.
2. Avoid staging unrelated user work.
3. Run backend tests.
4. Run frontend build.
5. Confirm `Backend/wwwroot` generated assets are included when the frontend changed.
