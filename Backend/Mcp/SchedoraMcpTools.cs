using System.ComponentModel;
using System.Globalization;
using System.Text.Json;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using InspectionApi.Services.PropertyHub;
using Microsoft.EntityFrameworkCore;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace InspectionApi.Mcp;

/// <summary>
/// MCP tools that expose Schedora's properties, inspection tasks, inspection history,
/// tenant contacts and AI inspection wording to AI assistants.
/// Writes go through the same services as the web app, so Google Calendar sync and
/// validation behave identically.
/// </summary>
[McpServerToolType]
public sealed class SchedoraMcpTools
{
    private const int MaxLimit = 200;

    private readonly AppDbContext _db;
    private readonly IInspectionTaskService _tasks;
    private readonly IReportService _reports;
    private readonly IAiInspectionService _ai;
    private readonly IPropertyDetailsService _details;
    private readonly ITenancyService _tenancies;

    public SchedoraMcpTools(
        AppDbContext db,
        IInspectionTaskService tasks,
        IReportService reports,
        IAiInspectionService ai,
        IPropertyDetailsService details,
        ITenancyService tenancies)
    {
        _db = db;
        _tasks = tasks;
        _reports = reports;
        _ai = ai;
        _details = details;
        _tenancies = tenancies;
    }

    // ─── Properties ─────────────────────────────────────────────

    [McpServerTool(Name = "search_properties", Title = "Search properties", ReadOnly = true, OpenWorld = false)]
    [Description("Find managed properties by (partial) address. Returns property ids needed by the other tools. Leave query empty to list the most recently added properties.")]
    public async Task<object> SearchProperties(
        [Description("Part of the address, e.g. '12 Queen' or 'Ponsonby'. Case-insensitive.")] string? query = null,
        [Description("Maximum results (1-200, default 20).")] int limit = 20,
        [Description("Also return properties that are no longer managed (default false).")] bool includeInactive = false,
        CancellationToken cancellationToken = default)
    {
        var q = _db.Properties.AsNoTracking().Where(p => includeInactive || p.IsActive);
        if (!string.IsNullOrWhiteSpace(query))
        {
            var matchingIds = await FindPropertyIdsAsync(query, cancellationToken);
            q = q.Where(p => matchingIds.Contains(p.Id));
        }

        var properties = await q
            .OrderByDescending(p => p.Id)
            .Take(ClampLimit(limit))
            .Select(p => new
            {
                p.Id,
                p.Address,
                p.OwnerName,
                p.IsActive,
                p.PropertyCondition,
                BillingPolicy = p.BillingPolicy.ToString(),
                TenantContactCount = p.TenantContacts.Count(c => !c.IsFormer),
                OpenTaskCount = _db.InspectionTasks.Count(t => t.PropertyId == p.Id),
                LastInspectionDate = _db.InspectionRecords
                    .Where(r => r.PropertyId == p.Id)
                    .Max(r => (DateTimeOffset?)r.ExecutionDate),
            })
            .ToListAsync(cancellationToken);

        return new
        {
            Count = properties.Count,
            Properties = properties.Select(p => new
            {
                p.Id,
                p.Address,
                p.OwnerName,
                p.IsActive,
                p.PropertyCondition,
                p.BillingPolicy,
                p.TenantContactCount,
                p.OpenTaskCount,
                LastInspectionDate = p.LastInspectionDate is { } d ? ToNzIso(d) : null,
            }),
        };
    }

    [McpServerTool(Name = "get_property", Title = "Get property details", ReadOnly = true, OpenWorld = false)]
    [Description("Full information page for one property: billing policy, condition notes, room details (keys, access, utilities, building), current tenancies, tenant contacts, open inspection tasks and recent inspection history. Past tenancies are in list_tenancies; building rules and notes that apply are found with search_records and its propertyId.")]
    public async Task<object> GetProperty(
        [Description("Property id from search_properties.")] int propertyId,
        [Description("How many recent inspection records to include (default 10).")] int historyLimit = 10,
        CancellationToken cancellationToken = default)
    {
        var property = await _db.Properties
            .AsNoTracking()
            .Include(p => p.TenantContacts)
            .FirstOrDefaultAsync(p => p.Id == propertyId, cancellationToken)
            ?? throw new McpException($"Property {propertyId} was not found.");

        var typeNames = await LoadTaskTypeNamesAsync(cancellationToken);

        var openTasks = await _db.InspectionTasks
            .AsNoTracking()
            .Where(t => t.PropertyId == propertyId)
            .OrderBy(t => t.ScheduledAt)
            .ToListAsync(cancellationToken);

        var history = await _db.InspectionRecords
            .AsNoTracking()
            .Where(r => r.PropertyId == propertyId)
            .OrderByDescending(r => r.ExecutionDate)
            .Take(ClampLimit(historyLimit))
            .ToListAsync(cancellationToken);

        var tenancies = await _tenancies.GetForPropertyAsync(propertyId, cancellationToken) ?? [];
        var contactTenancies = await _db.Tenancies.AsNoTracking().Where(t => t.PropertyId == propertyId).ToListAsync(cancellationToken);

        return new
        {
            property.Id,
            property.Address,
            property.OwnerName,
            property.IsActive,
            property.PropertyCondition,
            BillingPolicy = property.BillingPolicy.ToString(),
            BillingPolicyDescription = DescribeBillingPolicy(property.BillingPolicy),
            // UpdatedAt is null when nothing has been recorded yet.
            Details = await _details.GetAsync(propertyId, cancellationToken),
            CurrentTenancies = tenancies.Where(t => t.Status == TenancyStatus.Active),
            TenantContacts = property.TenantContacts
                .OrderBy(c => c.IsFormer)
                .ThenBy(c => c.Id)
                .Select(c => (Contact: c, Tenant: ContactTenants.Resolve(c, contactTenancies)))
                .Select(c => new
                {
                    c.Contact.Id,
                    c.Contact.Phone,
                    c.Contact.Email,
                    // Null when nobody knows.
                    Tenant = c.Tenant.Name,
                    c.Tenant.TenancyId,
                    c.Contact.LeaseDateEnded,
                    c.Contact.SourceAddress,
                    IsFormer = c.Tenant.HasLeft,
                }),
            OpenTasks = openTasks.Select(t => ToTaskResult(t, property.Address, typeNames)),
            RecentInspections = history.Select(r => ToRecordResult(r, property.Address, typeNames)),
        };
    }

    // ─── Task types ─────────────────────────────────────────────

    [McpServerTool(Name = "list_task_types", Title = "List inspection task types", ReadOnly = true, OpenWorld = false)]
    [Description("List inspection task types (e.g. Move In, Move Out, Routine). Use the returned id as typeId when creating or updating tasks.")]
    public async Task<object> ListTaskTypes(CancellationToken cancellationToken = default)
    {
        var types = await _db.TaskTypes
            .AsNoTracking()
            .OrderBy(t => t.DisplayOrder)
            .Select(t => new { t.Id, t.Name })
            .ToListAsync(cancellationToken);
        return new { TaskTypes = types };
    }

    // ─── Inspection tasks ───────────────────────────────────────

    [McpServerTool(Name = "list_tasks", Title = "List scheduled inspection tasks", ReadOnly = true, OpenWorld = false)]
    [Description("List open (not yet completed) inspection tasks, optionally within a date range or for one property. Dates are New Zealand local dates (Pacific/Auckland). Returned times are in NZ time. WaitUntil on an unscheduled task is the NZ date from which its visit can be arranged, for example because the tenant is away until then; it is not an appointment.")]
    public async Task<object> ListTasks(
        [Description("First day to include, yyyy-MM-dd (NZ date). Optional.")] string? fromDate = null,
        [Description("Last day to include, yyyy-MM-dd (NZ date, inclusive). Optional.")] string? toDate = null,
        [Description("Only tasks for this property id. Optional.")] int? propertyId = null,
        [Description("Include tasks that have no scheduled time yet (default true).")] bool includeUnscheduled = true,
        CancellationToken cancellationToken = default)
    {
        var from = ParseNzDateStart(fromDate, nameof(fromDate));
        var toExclusive = ParseNzDateEndExclusive(toDate, nameof(toDate));

        var q = _db.InspectionTasks.AsNoTracking().Include(t => t.Property).AsQueryable();
        if (propertyId.HasValue)
            q = q.Where(t => t.PropertyId == propertyId.Value);
        else
            q = q.Where(t => t.Property != null && t.Property.IsActive);
        if (from.HasValue)
            q = q.Where(t => t.ScheduledAt == null || t.ScheduledAt >= from.Value);
        if (toExclusive.HasValue)
            q = q.Where(t => t.ScheduledAt == null || t.ScheduledAt < toExclusive.Value);
        if (!includeUnscheduled)
            q = q.Where(t => t.ScheduledAt != null);

        var tasks = await q.ToListAsync(cancellationToken);
        var typeNames = await LoadTaskTypeNamesAsync(cancellationToken);

        var ordered = tasks
            .OrderBy(t => t.ScheduledAt.HasValue ? 0 : 1)
            .ThenBy(t => t.ScheduledAt)
            .Select(t => ToTaskResult(t, t.Property?.Address, typeNames))
            .ToList();

        return new { Count = ordered.Count, Tasks = ordered };
    }

    [McpServerTool(Name = "create_task", Title = "Schedule an inspection task", Destructive = false, OpenWorld = false)]
    [Description("Create an inspection task for a property. It appears in Schedora and is synced to Google Calendar. Use search_properties to find propertyId and list_task_types for typeId.")]
    public async Task<object> CreateTask(
        [Description("Property id.")] int propertyId,
        [Description("Task type id from list_task_types (default task types: 0 Move In, 1 Move Out, 2 Routine, 3 Other).")] int typeId,
        [Description("When the inspection is scheduled, ISO 8601. Without an offset it is treated as New Zealand local time, e.g. '2026-12-22T10:30'. Omit to leave unscheduled.")] string? scheduledAt = null,
        [Description("Whether this inspection is billable to the owner. Leave out unless the user said so: Schedora then follows the property's billing cycle, as its Add task form does.")] bool? isBillable = null,
        [Description("Free-text notes for the inspector.")] string? notes = null,
        [Description("For an unscheduled task: the first day to arrange the visit, yyyy-MM-dd (NZ date), for example when the tenant is back. Not an appointment. Ignored when scheduledAt is set.")] string? waitUntil = null,
        CancellationToken cancellationToken = default)
    {
        var scheduled = ParseNzDateTime(scheduledAt, nameof(scheduledAt));
        try
        {
            var created = await _tasks.CreateTaskAsync(new InspectionTaskCreateDto
            {
                PropertyId = propertyId,
                Type = typeId,
                ScheduledAt = scheduled?.ToUniversalTime().ToString("O"),
                IsBillable = isBillable ?? await SuggestBillableAsync(propertyId, cancellationToken),
                Notes = NormalizeNotes(notes),
                WaitUntil = waitUntil,
            });

            var typeNames = await LoadTaskTypeNamesAsync(cancellationToken);
            return new { Created = true, Task = ToTaskResult(created, typeNames) };
        }
        catch (ArgumentException ex)
        {
            throw new McpException(ex.Message);
        }
    }

    [McpServerTool(Name = "update_task", Title = "Update an inspection task", Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Change an open inspection task. Only the fields you pass are changed. Pass clearSchedule=true to make it unscheduled.")]
    public async Task<object> UpdateTask(
        [Description("Task id from list_tasks or get_property.")] int taskId,
        [Description("New scheduled time, ISO 8601 (NZ local time when no offset).")] string? scheduledAt = null,
        [Description("Set to true to remove the scheduled time.")] bool clearSchedule = false,
        [Description("New task type id.")] int? typeId = null,
        [Description("New billable flag.")] bool? isBillable = null,
        [Description("Replace the notes. Pass an empty string to clear them.")] string? notes = null,
        [Description("Move the task to another property id.")] int? propertyId = null,
        [Description("For an unscheduled task: the first day to arrange the visit, yyyy-MM-dd (NZ date). Pass an empty string to remove it. Setting a scheduled time removes it too.")] string? waitUntil = null,
        CancellationToken cancellationToken = default)
    {
        var existing = await _db.InspectionTasks
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken)
            ?? throw new McpException($"Task {taskId} was not found.");

        DateTimeOffset? newSchedule = existing.ScheduledAt;
        if (clearSchedule)
            newSchedule = null;
        else if (!string.IsNullOrWhiteSpace(scheduledAt))
            newSchedule = ParseNzDateTime(scheduledAt, nameof(scheduledAt));
        else if (newSchedule != null && !string.IsNullOrWhiteSpace(waitUntil))
            throw new McpException($"Task {taskId} already has a scheduled time, so it cannot wait. Pass clearSchedule=true as well to remove the time.");

        try
        {
            var updated = await _tasks.UpdateTaskAsync(taskId, new InspectionTaskUpdateDto
            {
                PropertyId = propertyId ?? existing.PropertyId,
                Type = typeId ?? (int)existing.Type,
                IsBillable = isBillable ?? existing.IsBillable,
                Notes = notes is null ? existing.Notes : NormalizeNotes(notes),
                ScheduledAt = newSchedule?.ToUniversalTime().ToString("O"),
                WaitUntil = waitUntil,
            });
            if (!updated)
                throw new McpException($"Task {taskId} was not found.");
        }
        catch (ArgumentException ex)
        {
            throw new McpException(ex.Message);
        }

        var task = await _db.InspectionTasks
            .AsNoTracking()
            .Include(t => t.Property)
            .FirstAsync(t => t.Id == taskId, cancellationToken);
        var typeNames = await LoadTaskTypeNamesAsync(cancellationToken);
        return new { Updated = true, Task = ToTaskResult(task, task.Property?.Address, typeNames) };
    }

    [McpServerTool(Name = "complete_task", Title = "Mark an inspection as done", Destructive = false, OpenWorld = false)]
    [Description("Mark an inspection task as done. The task is removed from the open list and an inspection history record is created (same as 'Done' on the Inspect page).")]
    public async Task<object> CompleteTask(
        [Description("Task id.")] int taskId,
        [Description("When the inspection was carried out, ISO 8601 or yyyy-MM-dd (NZ local time). Defaults to now.")] string? executionDate = null,
        [Description("Parking fee paid, in NZD (0-10000). Optional.")] decimal? parkingFee = null,
        CancellationToken cancellationToken = default)
    {
        if (parkingFee is < 0 or > 10000)
            throw new McpException("parkingFee must be between 0 and 10000.");

        var executed = ParseNzDateTime(executionDate, nameof(executionDate)) ?? DateTimeOffset.UtcNow;

        var task = await _db.InspectionTasks
            .AsNoTracking()
            .Include(t => t.Property)
            .FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken)
            ?? throw new McpException($"Task {taskId} was not found.");

        try
        {
            await _tasks.CompleteTaskAsync(taskId, new TaskCompletionDto
            {
                ExecutionDate = executed.ToUniversalTime().ToString("O"),
                ParkingFee = parkingFee,
            });
        }
        catch (ArgumentException ex)
        {
            throw new McpException(ex.Message);
        }

        return new
        {
            Completed = true,
            TaskId = taskId,
            PropertyAddress = task.Property?.Address,
            ExecutionDate = ToNzIso(executed),
            ParkingFee = parkingFee,
        };
    }

    [McpServerTool(Name = "delete_task", Title = "Delete an inspection task", Destructive = true, Idempotent = true, OpenWorld = false)]
    [Description("Permanently delete an open inspection task without recording an inspection (e.g. it was cancelled). Use complete_task instead if the inspection actually happened.")]
    public async Task<object> DeleteTask(
        [Description("Task id.")] int taskId,
        CancellationToken cancellationToken = default)
    {
        var deleted = await _tasks.DeleteTaskAsync(taskId);
        if (!deleted)
            throw new McpException($"Task {taskId} was not found.");
        return new { Deleted = true, TaskId = taskId };
    }

    // ─── History & reports ──────────────────────────────────────

    [McpServerTool(Name = "list_inspection_history", Title = "List completed inspections", ReadOnly = true, OpenWorld = false)]
    [Description("List completed inspections (inspection history), newest first. Filter by NZ date range, property id and/or address text.")]
    public async Task<object> ListInspectionHistory(
        [Description("First day to include, yyyy-MM-dd (NZ date). Optional.")] string? fromDate = null,
        [Description("Last day to include, yyyy-MM-dd (NZ date, inclusive). Optional.")] string? toDate = null,
        [Description("Only this property id. Optional.")] int? propertyId = null,
        [Description("Only properties whose address contains this text. Optional.")] string? addressQuery = null,
        [Description("Maximum records (1-200, default 50).")] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        var from = ParseNzDateStart(fromDate, nameof(fromDate));
        var toExclusive = ParseNzDateEndExclusive(toDate, nameof(toDate));

        var q = _db.InspectionRecords.AsNoTracking().Include(r => r.Property).AsQueryable();
        if (propertyId.HasValue)
            q = q.Where(r => r.PropertyId == propertyId.Value);
        if (!string.IsNullOrWhiteSpace(addressQuery))
        {
            var matchingIds = await FindPropertyIdsAsync(addressQuery, cancellationToken);
            q = q.Where(r => matchingIds.Contains(r.PropertyId));
        }
        if (from.HasValue)
            q = q.Where(r => r.ExecutionDate >= from.Value);
        if (toExclusive.HasValue)
            q = q.Where(r => r.ExecutionDate < toExclusive.Value);

        var records = await q
            .OrderByDescending(r => r.ExecutionDate)
            .Take(ClampLimit(limit))
            .ToListAsync(cancellationToken);
        var typeNames = await LoadTaskTypeNamesAsync(cancellationToken);

        return new
        {
            Count = records.Count,
            Records = records.Select(r => ToRecordResult(r, r.Property?.Address, typeNames)),
        };
    }

    [McpServerTool(Name = "get_payroll_report", Title = "Payroll report", ReadOnly = true, OpenWorld = false)]
    [Description("Report of charged inspections only in a date range: count, work units and parking fees. Free inspections are left out, so totals can be lower than the Work Report on the History page, which counts both; use list_inspection_history for all inspections. Defaults to the last 14 days.")]
    public async Task<object> GetPayrollReport(
        [Description("First day, yyyy-MM-dd. Optional (default: 13 days before toDate).")] string? fromDate = null,
        [Description("Last day, yyyy-MM-dd, inclusive. Optional (default: today).")] string? toDate = null,
        CancellationToken cancellationToken = default)
    {
        var end = ParseDateOnly(toDate, nameof(toDate)) ?? DateOnly.FromDateTime(NzNow().DateTime);
        var start = ParseDateOnly(fromDate, nameof(fromDate)) ?? end.AddDays(-13);
        if (start > end)
            throw new McpException("fromDate must not be after toDate.");
        if (end.DayNumber - start.DayNumber > 366)
            throw new McpException("The report range cannot exceed one year.");

        // ReportService compares against UTC instants; use NZ day boundaries.
        var startUtc = NzDayStart(start).UtcDateTime;
        var endUtc = NzDayStart(end.AddDays(1)).UtcDateTime.AddTicks(-1);
        var report = await _reports.GetPayrollReportAsync(
            DateTime.SpecifyKind(startUtc, DateTimeKind.Utc),
            DateTime.SpecifyKind(endUtc, DateTimeKind.Utc));

        var typeNames = await LoadTaskTypeNamesAsync(cancellationToken);
        return new
        {
            FromDate = start.ToString("yyyy-MM-dd"),
            ToDate = end.ToString("yyyy-MM-dd"),
            TotalInspections = report.Summary.TotalInspections,
            TotalWorkUnits = report.Inspections.Sum(i => i.WorkUnits),
            TotalParkingFees = report.Inspections.Sum(i => i.ParkingFee ?? 0m),
            Inspections = report.Inspections.Select(i => new
            {
                i.Id,
                ExecutionDate = ToNzIso(DateTimeOffset.Parse(i.ExecutionDate, CultureInfo.InvariantCulture)),
                i.PropertyAddress,
                Type = TypeName(i.Type, typeNames),
                i.WorkUnits,
                i.ParkingFee,
            }),
        };
    }

    // ─── Tenant contacts ────────────────────────────────────────

    [McpServerTool(Name = "search_tenant_contacts", Title = "Search tenant contacts", ReadOnly = true, OpenWorld = false)]
    [Description("Search imported tenant contacts (phone, email, lease end date) by address, tenant name, phone or email. tenant says whose contact it is; null means that nobody knows, so do not assume it. isFormer marks a tenant who has moved out: do not contact them about current visits.")]
    public async Task<object> SearchTenantContacts(
        [Description("Address, tenant name, phone or email fragment.")] string query,
        [Description("Maximum results (1-200, default 30).")] int limit = 30,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(query))
            throw new McpException("query is required.");

        var tenancies = (await _db.Tenancies
                .AsNoTracking()
                .Where(t => _db.TenantContacts.Any(c => c.PropertyId == t.PropertyId && c.TenancyId != null))
                .ToListAsync(cancellationToken))
            .ToLookup(t => t.PropertyId);
        var allContacts = (await _db.TenantContacts
                .AsNoTracking()
                .Include(c => c.Property)
                .OrderBy(c => c.PropertyId)
                .ThenBy(c => c.Id)
                .ToListAsync(cancellationToken))
            .Select(c => (Contact: c, Tenant: ContactTenants.Resolve(c, tenancies[c.PropertyId])))
            .Select(c => new
            {
                c.Contact.Id,
                c.Contact.PropertyId,
                PropertyAddress = c.Contact.Property?.Address ?? string.Empty,
                c.Contact.SourceAddress,
                c.Contact.Phone,
                c.Contact.Email,
                Tenant = c.Tenant.Name,
                c.Tenant.TenancyId,
                c.Contact.LeaseDateEnded,
                IsFormer = c.Tenant.HasLeft,
            });
        var contacts = allContacts
            .Where(c => ContactSearch.AddressMatches(c.PropertyAddress, query)
                || ContactSearch.AddressMatches(c.SourceAddress, query)
                || ContactSearch.PhoneMatches(c.Phone, query)
                || ContactSearch.Contains(c.Email, query)
                || (c.Tenant != null && !c.IsFormer && ContactSearch.NameMatches(c.Tenant, query)))
            .Take(ClampLimit(limit))
            .Select(c => new { c.Id, c.PropertyId, c.PropertyAddress, c.Phone, c.Email, c.Tenant, c.TenancyId, c.LeaseDateEnded, c.IsFormer })
            .ToList();

        return new { Count = contacts.Count, Contacts = contacts };
    }

    // ─── AI inspection wording ──────────────────────────────────

    [McpServerTool(Name = "polish_inspection_notes", Title = "Polish inspection notes", ReadOnly = true, OpenWorld = true)]
    [Description("Turn rough site notes into Schedora's professional NZ inspection wording (General Notes / Specific Advice, tenant tasks, owner notifications, plus a Chinese reference). Uses the AI provider configured on the Schedora server.")]
    public async Task<object> PolishInspectionNotes(
        [Description("Rough inspection notes (2-1200 characters, any language).")] string notes,
        [Description("Property address, for context. Optional.")] string? address = null,
        [Description("Inspection type name, e.g. 'Routine'. Optional.")] string? inspectionType = null,
        [Description("Whether the inspection is billable.")] bool isBillable = false,
        [Description("'full' (default) or 'generalOnly' for just the general record wording.")] string? outputMode = null,
        CancellationToken cancellationToken = default)
    {
        notes = notes?.Trim() ?? string.Empty;
        if (notes.Length is < 2 or > 1200)
            throw new McpException("notes must be between 2 and 1200 characters.");

        try
        {
            return await _ai.PolishInspectionNotesAsync(new AiInspectionPolishRequestDto
            {
                Notes = notes,
                Address = address,
                InspectionType = inspectionType,
                IsBillable = isBillable,
                OutputMode = outputMode,
            }, cancellationToken);
        }
        catch (InvalidOperationException ex)
        {
            throw new McpException($"AI wording is unavailable: {ex.Message}");
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or KeyNotFoundException
            || (ex is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            throw new McpException("AI wording is unavailable: the AI provider could not be reached or gave an unusable answer. Try again later.");
        }
    }

    // ─── Helpers ────────────────────────────────────────────────

    private static readonly TimeZoneInfo NzTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Pacific/Auckland");

    private static readonly string[] DateTimeFormats =
    {
        "yyyy-MM-dd'T'HH:mm",
        "yyyy-MM-dd'T'HH:mm:ss",
        "yyyy-MM-dd'T'HH:mm:ss.FFFFFFF",
        "yyyy-MM-dd HH:mm",
        "yyyy-MM-dd HH:mm:ss",
        "yyyy-MM-dd",
    };

    private static int ClampLimit(int limit) => Math.Clamp(limit, 1, MaxLimit);

    private static DateTimeOffset NzNow() => TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, NzTimeZone);

    public static DateTimeOffset NzDayStart(DateOnly date)
    {
        var local = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        return new DateTimeOffset(local, NzTimeZone.GetUtcOffset(local));
    }

    public static string ToNzIso(DateTimeOffset value) =>
        TimeZoneInfo.ConvertTime(value, NzTimeZone).ToString("yyyy-MM-dd'T'HH:mm:sszzz", CultureInfo.InvariantCulture);

    /// <summary>
    /// Parses an ISO 8601 date/time. Values with an explicit offset or 'Z' are honoured;
    /// values without one are treated as New Zealand local time.
    /// </summary>
    public static DateTimeOffset? ParseNzDateTime(string? value, string parameterName)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        var text = value.Trim();
        var hasOffset = text.EndsWith('Z') || text.EndsWith('z') ||
                        (text.Length > 10 && (text.LastIndexOf('+') > 10 || text.LastIndexOf('-') > 10));

        if (hasOffset)
        {
            if (DateTimeOffset.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.None, out var withOffset))
                return withOffset;
        }
        else if (DateTime.TryParseExact(text, DateTimeFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var local))
        {
            local = DateTime.SpecifyKind(local, DateTimeKind.Unspecified);
            return new DateTimeOffset(local, NzTimeZone.GetUtcOffset(local));
        }

        throw new McpException($"{parameterName} must be an ISO 8601 date/time such as 2026-12-22T10:30 (NZ time) or 2026-12-22T10:30:00+13:00.");
    }

    private static DateOnly? ParseDateOnly(string? value, string parameterName)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;
        if (DateOnly.TryParseExact(value.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            return date;
        throw new McpException($"{parameterName} must be a date in yyyy-MM-dd format.");
    }

    // Npgsql only accepts UTC DateTimeOffset values for timestamptz, so filters are converted to UTC.
    private static DateTimeOffset? ParseNzDateStart(string? value, string parameterName) =>
        ParseDateOnly(value, parameterName) is { } d ? NzDayStart(d).ToUniversalTime() : null;

    private static DateTimeOffset? ParseNzDateEndExclusive(string? value, string parameterName) =>
        ParseDateOnly(value, parameterName) is { } d ? NzDayStart(d.AddDays(1)).ToUniversalTime() : null;

    private static string? NormalizeNotes(string? notes) =>
        string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();

    /// <summary>Same rule as getSuggestedBillable in the web app: charged and free routine inspections take turns.</summary>
    private async Task<bool> SuggestBillableAsync(int propertyId, CancellationToken cancellationToken)
    {
        var sixMonthFree = await _db.Properties
            .AnyAsync(p => p.Id == propertyId && p.BillingPolicy == BillingPolicy.SixMonthFree, cancellationToken);
        if (sixMonthFree) return false;

        var since = DateTimeOffset.UtcNow.AddDays(-364);
        var lastRoutineWasCharged = await _db.InspectionRecords
            .Where(r => r.PropertyId == propertyId && r.Type == InspectionType.Routine && r.ExecutionDate >= since)
            .OrderByDescending(r => r.ExecutionDate)
            .Select(r => (bool?)r.IsCharged)
            .FirstOrDefaultAsync(cancellationToken);
        return lastRoutineWasCharged != true;
    }

    private async Task<List<int>> FindPropertyIdsAsync(string query, CancellationToken cancellationToken)
    {
        var addresses = await _db.Properties
            .AsNoTracking()
            .Select(p => new { p.Id, p.Address })
            .ToListAsync(cancellationToken);
        return addresses.Where(p => ContactSearch.AddressMatches(p.Address, query)).Select(p => p.Id).ToList();
    }

    private async Task<Dictionary<int, string>> LoadTaskTypeNamesAsync(CancellationToken cancellationToken) =>
        await _db.TaskTypes.AsNoTracking().ToDictionaryAsync(t => t.Id, t => t.Name, cancellationToken);

    private static string TypeName(int typeId, IReadOnlyDictionary<int, string> names) =>
        names.TryGetValue(typeId, out var name) ? name : ((InspectionType)typeId).ToString();

    private static string DescribeBillingPolicy(BillingPolicy policy) => policy switch
    {
        BillingPolicy.SixMonthFree => "Inspected every six months, not charged.",
        BillingPolicy.ThreeMonthToggle => "Inspected every three months, alternating charged and free.",
        _ => policy.ToString(),
    };

    private static object ToTaskResult(InspectionTask t, string? address, IReadOnlyDictionary<int, string> typeNames) => new
    {
        TaskId = t.Id,
        t.PropertyId,
        PropertyAddress = address,
        ScheduledAt = t.ScheduledAt is { } s ? ToNzIso(s) : null,
        WaitUntil = ApiDate.FormatDay(t.WaitUntil),
        TypeId = (int)t.Type,
        Type = TypeName((int)t.Type, typeNames),
        t.IsBillable,
        t.Notes,
    };

    private static object ToTaskResult(InspectionTaskDto t, IReadOnlyDictionary<int, string> typeNames) => new
    {
        TaskId = t.Id,
        t.PropertyId,
        t.PropertyAddress,
        ScheduledAt = string.IsNullOrEmpty(t.ScheduledAt)
            ? null
            : ToNzIso(DateTimeOffset.Parse(t.ScheduledAt, CultureInfo.InvariantCulture)),
        t.WaitUntil,
        TypeId = t.Type,
        Type = TypeName(t.Type, typeNames),
        t.IsBillable,
        t.Notes,
    };

    private static object ToRecordResult(InspectionRecord r, string? address, IReadOnlyDictionary<int, string> typeNames) => new
    {
        RecordId = r.Id,
        r.PropertyId,
        PropertyAddress = address,
        ExecutionDate = ToNzIso(r.ExecutionDate),
        Type = TypeName((int)r.Type, typeNames),
        r.IsCharged,
        r.WorkUnits,
        r.ParkingFee,
        r.Notes,
    };
}
