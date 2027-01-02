# Property hub

Buildings, room details, tenancies, notes and rules, and a catalogue of files, next to the inspection features. This is the contract shared by the API, the web pages, the MCP tools and the import.

The code that holds it:

- Tables: `Backend/Data/PropertyHubStartupSql.cs`, run at every startup
- Entities, lengths and ranges: `Backend/Models/Entities.cs`
- Requests and responses: `Backend/Models/DTOs/PropertyHubDtos.cs`
- Frontend types: `Frontend/src/types/propertyHub.ts`

## Rules

- The database only grows: no dropped or renamed tables or columns, no changes to existing data. Startup SQL must be safe to run again.
- No birthdays and no identity document numbers, and no fields for them.
- Tests, examples and pull requests use made-up data only, such as `1A/10 Example Street`.
- Do not log tenant names, addresses or notes.
- There are no delete endpoints. A tenancy ends through its status, a record is archived.

## Tables

Every field is optional unless marked required. Each table also has `Source` (300, where the information came from), `VerifiedOn` (date) and `UpdatedAt`.

Buildings, room details and tenancies have `NotApplicable` (200) as well: the names of important fields that are empty on purpose, as in `"hotWater, power"`. The fields that can be named are the ones that count as missing when they are empty:

- buildings: `coldWater`, `hotWater`, `power`, `paymentReferenceCode`
- room details: `buildingId`, `doorKeys` (only for a `Room`)
- tenancies: `tenantNames`, `weeklyRent`, `bond`, `endDate` (not for a periodic one)

They are declared once, with the attribute `FieldNames` in `Entities.cs`.

### Buildings

| Field | Type | Notes |
| --- | --- | --- |
| `Id` | integer | |
| `Name` | 200 | |
| `StreetAddress` | 200 | Required |
| `StreetAddressKey` | 500 | `StreetAddress` after `TenantContactImportService.NormalizeAddress`; unique. Set by the entity, not part of the API |
| `Suburb` | 100 | |
| `Postcode` | 10 | |
| `BodyCorporateNumber` | 50 | |
| `ManagerName`, `ManagerPhone`, `ManagerEmail` | 200, 80, 500 | |
| `ColdWater`, `HotWater`, `Power`, `Internet` | text | |
| `PaymentReferenceCode` | 50 | |
| `AccessNotes`, `Notes` | text | |

### PropertyDetails

One row at most for each property, in its own table so that the existing property endpoints stay the same.

| Field | Type | Notes |
| --- | --- | --- |
| `PropertyId` | integer | Primary key and foreign key. Deleted together with the property |
| `BuildingId` | integer | Emptied when the building is deleted |
| `UnitNumber` | 50 | |
| `UnitType` | enum | `Room` (0, default), `Carpark` (1), `Storage` (2) |
| `DwellingType` | 50 | |
| `Bedrooms`, `MaxPersons` | integer | |
| `DoorKeys`, `AccessTag`, `Letterbox`, `Carpark`, `CarparkRemote` | 300 each | |
| `Chattels` | text | |
| `UtilityOverrides` | text | Only what differs from the building |
| `PaymentReference` | 50 | When empty, pages show the unit number followed by the building's `PaymentReferenceCode` |

### Tenancies

A property can have several `Active` tenancies at once: let in parts, or an old and a new one during a handover. Phone numbers and emails stay in `TenantContacts`, which can point to a tenancy (`TenancyId`, `TenantName`, `IsTenantChosen`; see the import rules in `DEVELOPMENT.md`).

| Field | Type | Notes |
| --- | --- | --- |
| `Id` | integer | |
| `PropertyId` | integer | Required. A property with tenancies cannot be deleted |
| `SubUnit` | 50 | When let in parts, for example `Unit 1` |
| `TenantNames` | 500 | |
| `StartDate`, `EndDate` | date | |
| `IsPeriodic` | boolean | True when it goes on without an end date. It is then not on the lease expiry page and its end date does not count. Null when nobody has said so |
| `Weeks` | integer | |
| `WeeklyRent`, `Bond`, `RentInAdvance` | numeric(10,2) | |
| `Status` | enum | `Draft` (0, default), `Active` (1), `Renewed` (2), `Ended` (3) |
| `RenewalStatus` | enum | `NotAsked` (0, default), `Waiting` (1), `Renewing` (2), `NotRenewing` (3) |
| `DocumentPath` | 500 | Relative path |
| `Notes` | text | |

### Records

Notes, rules and explanations: one topic, one row.

| Field | Type | Notes |
| --- | --- | --- |
| `Id` | integer | |
| `BuildingId`, `PropertyId`, `TenancyId` | integer | What it belongs to: at most one of them. None means the whole company. What has records cannot be deleted |
| `Category` | 50, by name | `Rules`, `Notes`, `Payment`, `History`, `Utilities`, `Condition`, `Tenancy` or `Access` |
| `Title` | 200 | Required |
| `Body` | text | Required. Markdown, at most 100,000 characters. HTML in it is never run |
| `SourceKey` | 500 | Unique. Recognises the record in an import. A record written in Schedora gets `schedora:` and a random key |
| `IsArchived` | boolean | In place of deleting. Archived records are left out of lists and searches unless asked for |
| `CreatedAt` | timestamp | |

### Documents

A catalogue of agreements and other files: where each one is kept. The files and their contents are never stored here, because they hold birthdays and identity document numbers.

| Field | Type | Notes |
| --- | --- | --- |
| `Id` | integer | |
| `BuildingId`, `PropertyId`, `TenancyId` | integer | What it belongs to: exactly one of them. What has documents cannot be deleted |
| `Kind` | 50, by name | `Tenancy`, `Renewal`, `Bond`, `Rules`, `Registration`, `Report`, `Letter` or `Other` (default) |
| `Title` | 300 | Required |
| `FilePath` | 500 | Required, unique. Relative path, with the same rule as `DocumentPath`. Kept as it is, with Chinese characters, spaces and `#` |
| `FormerPaths` | text | The paths it had before they were changed in Schedora, one on each line. Only the import uses them |
| `DocumentDate` | date | |
| `IsArchived` | boolean | As for records |

## API

All endpoints need a signed-in user. Dates are `yyyy-MM-dd`. Enums are the English names above; numbers are rejected.

| Method | Path | Request | Response |
| --- | --- | --- | --- |
| GET | `/api/buildings?query=` | | `BuildingDto[]`, with the number of units |
| GET | `/api/buildings/{id}` | | `BuildingWithUnitsDto` |
| POST | `/api/buildings` | `BuildingInputDto` | `BuildingDto` |
| PUT | `/api/buildings/{id}` | `BuildingUpdateDto` | `BuildingDto` |
| GET | `/api/properties/{id}/details` | | `PropertyDetailsDto`; empty values, not 404, when nothing is recorded (`updatedAt` is then null) |
| PUT | `/api/properties/{id}/details` | `PropertyDetailsUpdateDto` | `PropertyDetailsDto` |
| GET | `/api/properties/{id}/tenancies` | | `TenancyDto[]`, newest first |
| POST | `/api/properties/{id}/tenancies` | `TenancyInputDto` | `TenancyDto` |
| PUT | `/api/tenancies/{id}` | `TenancyUpdateDto` | `TenancyDto` |
| GET | `/api/tenancies/expiring?days=90` | | `ExpiringTenancyDto[]`: `Active` tenancies of managed properties that have passed their end date or reach it within that many days. `nextTenancyStart` is the start of the active tenancy that follows, or null |
| GET | `/api/tenancies/unrecorded-renewals` | | `ExpiringTenancyDto[]`: `Renewed` tenancies of managed properties with an end date, but no tenancy that follows |
| GET | `/api/records?query=&category=&buildingId=&propertyId=&tenancyId=&companyWide=&includeArchived=` | | `RecordSummaryDto[]`: title and a snippet of about 200 characters, never the whole text |
| GET | `/api/records/{id}` | | `RecordDto` |
| POST | `/api/records` | `RecordInputDto` | `RecordDto` |
| PUT | `/api/records/{id}` | `RecordUpdateDto` | `RecordDto` |
| GET | `/api/documents?query=&kind=&buildingId=&propertyId=&tenancyId=&includeArchived=` | | `DocumentDto[]`, the newest first. `query` looks in the title and the path; `propertyId` works as for records. Entries are only added by the import |
| GET | `/api/documents/{id}` | | `DocumentDto` |
| PUT | `/api/documents/{id}` | `DocumentUpdateDto` | `DocumentDto`. A new `filePath` changes the entry only, never the file itself |
| GET | `/api/today` | | `TodayDto`: open visits up to the end of today, tenancies that end within 35 days, renewals without a new tenancy, and the numbers of due inspections and of records with missing information. A part that fails is null and the others are still there. The page narrows the ending tenancies to those whose last day to give notice is at most 14 days away |
| GET | `/api/missing-info` | | `MissingInfoDto[]`: buildings, room details and active tenancies of managed properties with an important field that is empty. `missing` names these fields, `notApplicable` those that are marked |

Every word of `query` has to be in the title, the text or the category; those with a word in the title come first. `propertyId` gives the records of the property, of its tenancies and of its building; `buildingId` only those of the building itself. To move a record, set the old link to `null` in the same `PUT`.

In a `PUT`, a field that is left out keeps its saved value and `null` clears it. The input DTOs use `Optional<T>` for this: `entity.Notes = input.Notes.Or(entity.Notes)`. After applying an input, validate the entity, because lengths and ranges are declared there only.

The update DTOs are the input DTOs with one more optional field, `expectedUpdatedAt`: the `updatedAt` of the record that the change is based on, or `null` for room details that were not recorded yet. When the saved record has another one, the answer is 409 with a `message` and nothing is saved. `UpdatedAt` is a concurrency token, so the same `UPDATE` compares and stores. Without the field, as from the MCP tools, the last one to save wins, and only the fields it sent are written.

The pages always send it. A form reads the record again before saving and stops when a field that was edited has also been changed by someone else; changes to other fields stay. It then sends the `updatedAt` of what it just read. The renewal choice on the lease expiry page sends the one from the list.

`BuildingsController`, `PropertyDetailsController`, `TenanciesController` and `RecordsController` are thin; the rules are in `Backend/Services/PropertyHub/`, shared with the MCP tools. Invalid input is answered with 400 and a `message` that never repeats the submitted values. Blank text is saved as null, and `updatedAt` only moves when something changed, always to a later time. A null character in a text is invalid input.

A tenancy follows another one when it is for the same `subUnit`, or one of the two has none, and it starts later, at most 31 days before the other ends. A renewal stays unrecorded until such a tenancy exists; setting the old one to `Ended` says that none is needed.

"Today" is the calendar day in `Pacific/Auckland`, on the pages too (`nzToday`). `days` is 0 to 366; a tenancy ending today has `daysLeft` 0.

`GET /api/properties` also returns `leaseEnds`, the end dates of all active tenancies, earliest first, `activeTenancies`, the same with `subUnit`, `tenantNames` and those without an end date, `buildingName`, and `nextInspectionAt`, the earliest scheduled open task.

The units of `GET /api/buildings/{id}` have `activeTenancies` too. `GET /api/tenantcontacts` adds `currentTenants`, the names on the property's active tenancies, and `search` looks in them.

## Import

On the Config page, "Import file" shows the preview first and imports after a second click. The page uses the two endpoints below.

`POST /api/property-hub/preview` and `POST /api/property-hub/import` take one JSON file as the form field `file` and answer with the same summary. The preview stores nothing. The import works everything out again and stores it in one transaction: all or nothing. Imports run one after the other, and other changes to these tables wait until one is done.

```json
{
  "version": 1,
  "generatedOn": "2027-01-02",
  "palaceListDate": "2026-12-20",
  "palaceContactsDate": "2026-12-20",
  "buildings": [
    { "streetAddress": "10 Example Street", "name": "Example Tower", "hotWater": "Gas", "source": "Example file" }
  ],
  "propertyDetails": [
    { "propertyAddress": "1A/10 Example Street", "buildingStreetAddress": "10 Example Street", "unitNumber": "1A", "chattels": "Oven\nFridge" }
  ],
  "tenancies": [
    { "propertyAddress": "1A/10 Example Street", "subUnit": "Unit 1", "startDate": "2026-04-05", "endDate": "2027-04-04", "status": "Active", "weeklyRent": 500.5 }
  ],
  "records": [
    { "sourceKey": "rules/example-tower.md#moving", "buildingStreetAddress": "10 Example Street", "category": "Rules", "title": "Moving in and out", "body": "Book the lift **two days** ahead." }
  ],
  "documents": [
    { "path": "Agreements/1A Example Street/Agreement 2026.pdf", "propertyAddress": "1A/10 Example Street", "kind": "Tenancy", "title": "Agreement 2026", "documentDate": "2026-04-01" }
  ]
}
```

- Any other `version` is refused. Each list may be missing. The dates at the top are only repeated in the answer.
- The other fields are the columns above in camelCase, without `id`, `propertyId`, `buildingId`, `tenancyId`, `streetAddressKey`, `createdAt` and `updatedAt`. Dates are `yyyy-MM-dd`, enums their English names. A field that is missing, null or blank means "not provided" and never clears anything. Unknown fields are reported and left out.
- Addresses have to be the same after `NormalizeAddress`. Nothing is guessed. When two properties have the address, the managed one is used if there is exactly one.
- A building is recognised by `streetAddress`. `buildingStreetAddress` is optional; a stand-alone house has none.
- A tenancy is recognised by the property, `subUnit` and `startDate`. Without a start date it only counts as the same when exactly one saved tenancy of that property and `subUnit` has no start date either. If there are only others, it is left for checking by hand.
- A record is recognised by `sourceKey`, which is required. It belongs to `buildingStreetAddress` or `propertyAddress`, or to the whole company when neither is given. For a tenancy, `propertyAddress` comes with `tenancyStartDate` (`"none"` when it has no start date) and, when let in parts, `tenancySubUnit`. What it names has to be saved already or be in the same file; otherwise the record is left out and listed, never saved for the whole company. When a saved record belongs to something else, that is a conflict with the field `belongsTo`.
- A document is recognised by `path`, which is the column `FilePath`. When the path was changed in Schedora, the old one still stands for the same document, so a file with it adds nothing. A document that has the path now comes first; when several had it before, the entry is left for checking by hand. `formerPaths` is in an export, so that another database knows them too; on a saved document it changes nothing. It names what it belongs to in the same way, but always has to name something.
- Only empty fields of saved records are filled. A different saved value is kept and listed under `conflicts`, with the source and `verifiedOn` of both sides. `unitType`, `status` and `renewalStatus` always have a value, so on a saved record a difference is a conflict.
- To save the value in the file instead, send the conflict back with the import: the form field `choices` is a JSON list of `{ list, row, field, inFile, updatedAt }`, copied from the preview. The page has a checkbox for each conflict and for each field. The file's `source` and `verifiedOn`, when given, are saved with it. When the record has another `updatedAt` by then, or the file another value, the saved value stays and the conflict has `changedSincePreview`. `taken` counts the replaced values. Without `choices` nothing is replaced.
- Entries that name the same thing twice in one file are all left out.

In the answer each list has `total`, `new`, `filled`, `unchanged` and `skipped`. `problems` names the list, the row (from 1), the address and the reason; `rowSkipped` is false when only a part of the row was left out. Importing the same file again changes nothing.

## Export

`GET /api/property-hub/export` answers with everything that is saved as one file in the format above, for programs on the office computers and for comparing. The Config page has an "Export" button.

- It needs a signed-in user or the MCP key, as `Authorization: Bearer <key>` or `X-Api-Key: <key>`. The key opens nothing else under `/api`. The endpoint only reads, is never cached, and logs numbers only.
- Importing the file into the same database changes nothing. Importing it into another one that has the same properties gives the same data; properties themselves are not part of it.
- Empty fields are left out. The order of entries and fields is fixed, with one field on each line, so a plain text comparison of two exports shows what changed.
- When a managed property and a former one have the same address, the import takes the address for the managed one. Entries of the former one are therefore not in the lists, but named under `leftOut` at the end.
- Tenancies of one property with the same `subUnit` and `startDate` are all in the file, but the import cannot tell them apart and leaves them for checking by hand. Records and documents of such a tenancy are under `leftOut`.

Files hold private information: keep them out of every repository.

## MCP tools

`Backend/Mcp/PropertyHubMcpTools.cs` uses the same services. Assistants often send null for a parameter they do not use, so there null means "left out", and emptying a field takes its name in `clearFields`. Updates return the changed fields with their values before and after. There is no delete tool.

`search_records` gives titles and snippets, `get_record` one full text. `get_property` does not include records. `search_documents` gives the path of a file, never the file.

## Trial site

`./scripts/demo.sh` starts Schedora on this computer with made-up data: 5 buildings, 30 properties and tenancies that are running, ending within 90 days, past their end date, let in parts, handed over between two tenants, or incomplete. All dates count from today. It needs the same programs as `scripts/e2e.sh` (macOS: `brew install postgresql@16`, Node and the .NET SDK).

Open the printed address and sign in with `demo` / `demo`. Every page carries a yellow bar saying it is the trial site. Ctrl+C stops it and deletes everything. It never reads `appsettings.local.json` and never contacts the live database, Google or the AI provider; AI wording is a fixed sample text.
