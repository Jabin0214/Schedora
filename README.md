# Schedora

Schedora is a property inspection management system built with ASP.NET Core and React. It helps manage properties, schedule inspection work, review history, and sync data to Google Calendar and Google Sheets.

## Overview

- Backend: ASP.NET Core Web API on .NET 9
- Frontend: React 19 + TypeScript + Vite
- Database: PostgreSQL
- Hosting model: the backend can serve the built frontend from `Backend/wwwroot`
- Optional integrations: Google Calendar, Google Sheets, scheduled daily sync, AI inspection wording via a DeepSeek-compatible chat model
- AI assistant access: a built-in MCP server at `/mcp` so Claude, Cursor, Codex and other MCP clients can work with Schedora data

## Main Features

- Manage properties and billing policies
- View a per-property information page with tenant contacts, open tasks, and inspection history
- Import Palace tenant contact CSV exports, safely match them to existing properties, preview changes, and deduplicate repeated contact rows
- Create, update, complete, and archive inspection tasks
- Complete inspection tasks directly from the Inspect workflow
- View inspection history and payroll-style reports
- Manage task types
- Calendar-style task view in the frontend
- Sync tasks to Google Calendar and Google Sheets
- Run a daily background sync job
- Generate professional AI inspection wording from rough site notes, with tenant tasks and landlord maintenance notifications separated
- Keep AI inspection output in a fixed General Notes / Specific Advice format for easier review and reuse
- Let your own AI assistant look up properties, schedule and complete inspections, and pull reports through MCP

## Project Structure

```text
Schedora/
├── Backend/                 ASP.NET Core API and static hosting
├── Frontend/                React application
├── scripts/schedora.sh      Background runner for macOS
├── .runtime/                PID files used by the helper script
└── Schedora.sln             Solution file
```

Important backend files:

- `Backend/Program.cs`: service registration, database setup, CORS, static file hosting
- `Backend/appsettings.json`: shared app settings
- `Backend/appsettings.local.json`: local secrets and machine-specific config
- `Backend/Properties/launchSettings.json`: local launch profiles

Important frontend files:

- `Frontend/src/App.tsx`: main layout and routes
- `Frontend/src/config/api.ts`: API base URL configuration
- `Frontend/vite.config.ts`: dev server config and build output to `Backend/wwwroot`
- `Frontend/src/pages/PropertiesPage.tsx`: property list and entrypoint into each property information page
- `Frontend/src/pages/PropertyDetailsPage.tsx`: one-property information workspace
- `Frontend/src/pages/TenantContactsPage.tsx`: tenant contact import, preview, search, and property-level summary

Additional developer notes:

- `docs/DEVELOPMENT.md`: feature workflow notes, database startup conventions, CSV import rules, and release checklist
- `docs/BACKUP.md`: how to back up the database, schedule it, and restore it
- `docs/RELEASE_PROPERTY_HUB.md`: how to put the property hub live, and how to go back

## Requirements

- .NET 9 SDK
- Node.js 18+ and npm
- PostgreSQL database

## Configuration

The app expects a database connection string and can optionally use Google credentials.

Create `Backend/appsettings.local.json` for local development:

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Host=<host>;Database=<db>;Username=<user>;Password=<pass>"
  },
  "Google": {
    "CredentialsPath": "google-credentials.json",
    "CalendarId": "",
    "SheetId": "",
    "DailySyncHour": 8
  },
  "Ai": {
    "BaseUrl": "https://api.deepseek.com",
    "Model": "deepseek-chat",
    "ApiKey": "<deepseek-api-key>"
  },
  "Mcp": {
    "ApiKey": "<output of: openssl rand -hex 32>"
  }
}
```

Notes:

- `appsettings.local.json` is loaded by the backend and is intended for local secrets.
- `appsettings.local.json` and `google-credentials.json` are excluded from publish output; production secrets must be configured through hosting environment settings.
- `Jwt:Secret` must be at least 32 characters. Generate a unique random value for each deployment and never commit it.
- JWT sessions default to 24 hours. `Jwt:ExpiryHours` must be greater than 0 and no more than 720 hours; explicit overrides within that range remain supported.
- Login is limited to five attempts per source address (per /64 network for IPv6) per minute. The local Cloudflare Tunnel client address is read from `CF-Connecting-IP` only when the immediate connection is loopback, preventing public callers from spoofing the rate-limit key. Rejected requests return HTTP 429 with a retry hint.
- If Google sync is enabled, place the credential file in `Backend/` unless you configure a different path.
- The AI inspection feature uses an OpenAI-compatible chat completions endpoint. The defaults are set for DeepSeek, and only `Ai:ApiKey` is required for local use.
- The frontend uses `VITE_API_BASE_URL` and defaults to same-origin `/api`. Local Vite development proxies `/api` to the ASP.NET backend.

### AI inspection wording

On the Inspect page, enter rough inspection notes and choose `记录 + 租客 + 房东`. The backend sends the notes, property address, inspection type, and billable flag to the configured AI provider, then returns English text for use and Chinese text for review:

- `English General`: official record wording, structured as General Notes and Specific Advice with fixed labels:
  - Overall Presentation
  - Tenant Care
  - Maintenance
  - Risk Areas
  - Assessment
  - Tenant Tasks
  - Owner Notifications
- `English Tenant`: tenant-facing tasks, including a two-week photo follow-up requirement for cleaning or minor-care issues
- `English Landlord`: owner-facing maintenance, hazard, leak, mould, or damage notifications
- `Chinese reference`: proofreading-only text to help the inspector quickly catch issues before using the English wording

The prompt is written for a professional New Zealand property inspector/property manager voice. It tells the model to stay objective, separate tenant responsibilities from landlord maintenance, avoid legal advice, and avoid inventing facts not present in the rough notes.

The Inspect page also supports completing an inspection task in place. Use `Done`, confirm the execution date and optional parking fee, and the task is moved into inspection history by the backend.

### Tenant contacts and property information

Tenant contact data is stored under each property rather than as a standalone address book.

- Contacts are imported from Palace tenant contact CSV exports.
- The importer matches rows to existing `Properties` by normalized address only. It intentionally avoids fuzzy matching so contacts are not attached to the wrong unit.
- Supported Palace email columns include `Tenant Group Email` and `Tenant Email 1`.
- If the export contains `Tenant Group Lease Date Ended`, it is stored as `LeaseDateEnded`.
- Exact duplicate contact rows for the same property, phone, email, and lease-end value are skipped during import.
- `Check CSV` previews matched rows, unmatched rows, existing rows that would be replaced, unchanged rows, and new/changed rows.
- `Apply Update` replaces contacts only for properties matched by the uploaded CSV. Contacts for properties missing from that CSV are left untouched.
- Contacts marked `IsFormer` belong to tenants who have moved out. They are shown with a `Former tenant` label, are not selected when emailing a tenant, and are never replaced or removed by an import.

Frontend workflow:

1. Open `Contacts`.
2. Choose a Palace CSV.
3. Click `Check CSV`.
4. Review the summary and unmatched examples.
5. Click `Apply Update` when the result looks right.
6. Open a property from `Properties` or from the Contacts summary to see the full property information page.

### Azure App Service settings

When deploying to Azure App Service, configure these app settings in Azure instead of relying on local files:

```text
ConnectionStrings__DefaultConnection
Jwt__Secret
Jwt__Issuer
Jwt__Audience
Jwt__ExpiryHours
Auth__Credentials__Username
Auth__Credentials__Password
Google__CredentialsJson
Google__CalendarId
Google__SheetId
Google__DailySyncHour
Ai__BaseUrl
Ai__Model
Ai__ApiKey
Mcp__ApiKey
WEBSITE_TIME_ZONE
```

`Jwt__Secret` is required at startup. If it is missing, the app exits during boot and Azure Free tier can quickly exhaust its worker stop quota.

## Run Locally

There are two common ways to run the project.

### Option 1: Full local development

Use this when you want a separate React dev server with hot reload.

1. Start the backend:

```bash
cd Backend
dotnet restore
dotnet watch run --launch-profile http
```

2. Start the frontend in another terminal:

```bash
cd Frontend
npm install
npm run dev
```

Default local URLs:

- Backend: `http://localhost:5097`
- Swagger: `http://localhost:5097/swagger` (only from the same machine, not through the tunnel)
- Frontend dev server: `http://localhost:3000`

If needed:

```bash
cd Frontend
VITE_API_BASE_URL=http://localhost:5097/api npm run dev
```

### Option 2: Backend serves the built frontend

Use this when you want a single app entrypoint from the backend.

1. Build the frontend into `Backend/wwwroot`:

```bash
cd Frontend
npm install
npm run build
```

2. Start the backend:

```bash
cd Backend
dotnet restore
dotnet run --launch-profile http
```

Then open:

- App: `http://localhost:5097`
- API: `http://localhost:5097/api/...`

## Background Mode on macOS

The repo includes a helper script for running the backend and frontend watcher in the background:

```bash
./scripts/schedora.sh status
./scripts/schedora.sh start
./scripts/schedora.sh stop
./scripts/schedora.sh restart
```

What it does:

- Starts the backend with `dotnet watch run`
- Starts a frontend build watcher with `npm run build -- --watch`
- Writes frontend output into `Backend/wwwroot`
- Writes logs to:
  - `~/Library/Logs/schedora-backend.log`
  - `~/Library/Logs/schedora-frontend.log`

In this mode, the frontend is not served from a separate Vite dev-server port. The frontend watcher rebuilds the React app into `Backend/wwwroot`, and the backend serves that directory from the same origin:

- Local app: `http://127.0.0.1:5097`
- Frontend output: `Backend/wwwroot`

## LaunchAgent

On macOS, this project may also be configured through `launchd`.

Common files:

- `~/Library/LaunchAgents/com.schedora.backend.plist`
- `~/Library/LaunchAgents/com.schedora.frontend.plist`

Useful commands:

```bash
launchctl list | rg "com\\.schedora\\."
launchctl print gui/$(id -u)/com.schedora.backend
launchctl print gui/$(id -u)/com.schedora.frontend
```

## Fixed Public Access

This machine is configured to serve Schedora publicly through Cloudflare Tunnel at:

- `https://schedora.jabinchen.com`

Current routing:

```text
schedora.jabinchen.com
  -> Vercel DNS CNAME
  -> Cloudflare Tunnel
  -> http://127.0.0.1:5097
  -> Backend/wwwroot and /api
```

The Vercel DNS record for `jabinchen.com` must include:

```text
Name: schedora
Type: CNAME
Value: 5d1c70a2-a835-4b25-8158-6f5003a9a8a4.cfargotunnel.com
```

Cloudflare Tunnel details:

```text
Tunnel name: schedora-jabinchen
Tunnel ID: 5d1c70a2-a835-4b25-8158-6f5003a9a8a4
Local service: http://127.0.0.1:5097
```

Important local files:

- `~/.cloudflared/config.yml`
- `~/.cloudflared/5d1c70a2-a835-4b25-8158-6f5003a9a8a4.json`
- `~/Library/LaunchAgents/com.cloudflare.cloudflared.plist`

The Cloudflare LaunchAgent runs:

```bash
cloudflared tunnel --config ~/.cloudflared/config.yml run schedora-jabinchen
```

To check the public-access stack:

```bash
./scripts/schedora.sh status
launchctl print gui/$(id -u)/com.cloudflare.cloudflared
cloudflared tunnel info schedora-jabinchen
dig +short CNAME schedora.jabinchen.com
curl -I https://schedora.jabinchen.com
```

Operational notes:

- The Mac must be awake, powered on, and online for the public URL to work.
- The backend must keep serving `http://127.0.0.1:5097`.
- The frontend watcher must keep writing the built frontend into `Backend/wwwroot`.
- Do not delete the Cloudflare credentials file, Cloudflare config, Cloudflare LaunchAgent, or the Vercel `schedora` CNAME.
- This setup intentionally uses `jabinchen.com`. Do not reuse `the-one.co.nz` or `bulid.org` for this project.

## API Surface

Main backend controllers currently include:

- `/api/properties`
- `/api/tenantcontacts`
- `/api/inspectiontasks`
- `/api/inspectionrecords`
- `/api/tasktypes`
- `/api/reports`
- `/api/googlesync`
- `/api/ai/inspection-polish`
- `/mcp` (Model Context Protocol endpoint for AI assistants, see below)

For request and response details, use Swagger locally in development:

- `http://localhost:5097/swagger`

## AI Assistant Access (MCP)

Schedora includes a [Model Context Protocol](https://modelcontextprotocol.io) server, so an AI assistant such as Claude Code, Claude Desktop, Cursor or Codex can work with your Schedora data directly.

### Enable it

1. Generate a key: `openssl rand -hex 32`
2. Add it to `Backend/appsettings.local.json` (or `Mcp__ApiKey` on Azure):

   ```json
   { "Mcp": { "ApiKey": "<your-key>" } }
   ```

3. Restart the backend (`./scripts/schedora.sh restart`). The log shows `✅ MCP server enabled at /mcp`.

If `Mcp:ApiKey` is empty the endpoint is not mapped at all. Keys shorter than 32 characters stop the app at startup. The key only unlocks `/mcp`; it does not work for `/api/*`, and the browser login JWT does not work for `/mcp`. To revoke access, change or remove the key and restart.

Endpoint: `https://schedora.jabinchen.com/mcp` (or `http://127.0.0.1:5097/mcp` locally). Send the key as `Authorization: Bearer <key>` or `X-Api-Key: <key>`. The server uses the Streamable HTTP transport in stateless mode, so it works through Cloudflare Tunnel without session affinity.

### Connect your AI

Claude Code:

```bash
claude mcp add --transport http schedora https://schedora.jabinchen.com/mcp \
  --header "Authorization: Bearer <your-key>"
```

Cursor (`~/.cursor/mcp.json`) and other clients that accept a URL plus headers:

```json
{
  "mcpServers": {
    "schedora": {
      "url": "https://schedora.jabinchen.com/mcp",
      "headers": { "Authorization": "Bearer <your-key>" }
    }
  }
}
```

Claude Desktop (`claude_desktop_config.json`), through the `mcp-remote` bridge:

```json
{
  "mcpServers": {
    "schedora": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://schedora.jabinchen.com/mcp", "--header", "Authorization:${SCHEDORA_AUTH}"],
      "env": { "SCHEDORA_AUTH": "Bearer <your-key>" }
    }
  }
}
```

Codex CLI (`~/.codex/config.toml`), with the key in the `SCHEDORA_MCP_KEY` environment variable:

```toml
[mcp_servers.schedora]
url = "https://schedora.jabinchen.com/mcp"
bearer_token_env_var = "SCHEDORA_MCP_KEY"
```

### Tools

| Tool | What it does |
| --- | --- |
| `search_properties` | Find properties by address fragment; returns ids, billing policy, open task count, last inspection |
| `get_property` | One property's details, keys, utilities, building, current tenancies, tenant contacts, open tasks and recent inspections |
| `list_task_types` | Task type ids (Move In, Move Out, Routine, ...) |
| `list_tasks` | Open inspection tasks, filtered by NZ date range and/or property |
| `create_task` | Schedule an inspection (synced to Google Calendar like the web app) |
| `update_task` | Reschedule or edit a task; only the fields passed change |
| `complete_task` | Mark a task done and move it into inspection history |
| `delete_task` | Delete a cancelled task without recording an inspection |
| `list_inspection_history` | Completed inspections by date range, property or address |
| `get_payroll_report` | Charged inspections, work units and parking fees for a period |
| `search_tenant_contacts` | Tenant phone, email and lease end by address, phone or email |
| `polish_inspection_notes` | Turn rough notes into the standard NZ inspection wording |
| `search_buildings` | Find buildings by name, address, suburb or body corporate number |
| `get_building` | One building with its utilities, access, manager and units |
| `update_building` | Change building information; only the fields passed change |
| `update_property_details` | Change keys, access, unit details, chattels or the building of a property |
| `list_tenancies` | All tenancies of a property, including past ones |
| `create_tenancy` | Add a tenancy to a property |
| `update_tenancy` | Change a tenancy, such as its renewal answer or status |
| `list_expiring_tenancies` | Active tenancies that end soon or have passed their end date |

Dates and times without an offset are treated as New Zealand local time (`Pacific/Auckland`), and all returned times are in NZ time. Writes go through the same services as the web app, so validation and Google sync behave the same.

## Google Sync

Google integration is handled in the backend service layer and includes:

- Full sync to Google Calendar
- Full sync to Google Sheets
- A hosted background service for daily sync

Manual sync endpoints:

- `POST /api/googlesync/calendar`
- `POST /api/googlesync/sheets`
- `POST /api/googlesync/all`

If Google credentials or IDs are missing, related features will not work correctly.

## AI Provider

The AI inspection endpoint is configured under `Ai` in ASP.NET configuration:

```json
{
  "Ai": {
    "BaseUrl": "https://api.deepseek.com",
    "Model": "deepseek-chat",
    "ApiKey": "<secret>"
  }
}
```

`BaseUrl` should point to the provider root that exposes `/chat/completions`. The backend adds the `/chat/completions` path itself. The API key must stay on the backend; do not expose it through Vite environment variables or frontend code.

If AI configuration is missing or the provider is unavailable, the Inspect page will show an error message and the original note remains unchanged.

## Validation Before Push

Run these checks before publishing changes:

```bash
dotnet test Backend.Tests/Backend.Tests.csproj
cd Frontend
npm audit --audit-level=moderate
npm run test
npm run lint
npm run build
```

The frontend build writes production assets into `Backend/wwwroot`, so changes under `Backend/wwwroot` are expected after `npm run build`.

## Troubleshooting

### Backend starts but cannot use data

- Check `Backend/appsettings.local.json`
- Verify `ConnectionStrings:DefaultConnection`
- Check the backend log output for database connection errors

### Frontend cannot reach the API

- Confirm the backend is running on `http://localhost:5097`
- Confirm `VITE_API_BASE_URL` if you are using the Vite dev server
- If you are using the built frontend served by ASP.NET, make sure `Frontend` has been built into `Backend/wwwroot`

### Public URL is down

Check the local app first:

```bash
./scripts/schedora.sh status
curl -I http://127.0.0.1:5097
```

If the local app is down, restart Schedora:

```bash
./scripts/schedora.sh restart
```

If the local app is healthy, check the tunnel and DNS:

```bash
launchctl print gui/$(id -u)/com.cloudflare.cloudflared
cloudflared tunnel info schedora-jabinchen
dig +short CNAME schedora.jabinchen.com
curl -I https://schedora.jabinchen.com
```

The expected CNAME target is:

```text
5d1c70a2-a835-4b25-8158-6f5003a9a8a4.cfargotunnel.com
```

### Background services appear to be running

Check:

```bash
./scripts/schedora.sh status
launchctl list | rg "com\\.schedora\\."
ps aux | rg -i "schedora|dotnet watch|InspectionApi|vite"
```

## Notes

- The backend loads `appsettings.local.json` in addition to the default config files.
- The frontend build output is intentionally written into `Backend/wwwroot`.
- In development, Swagger is enabled automatically.
