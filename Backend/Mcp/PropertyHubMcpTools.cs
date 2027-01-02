using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Nodes;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace InspectionApi.Mcp;

/// <summary>
/// MCP tools for buildings, room details, tenancies, records and documents. They use the same services as the web app, so
/// validation is identical. There is no delete tool: a tenancy ends through its status, and a record is archived.
/// </summary>
[McpServerToolType]
public sealed class PropertyHubMcpTools(
    IBuildingService buildings, IPropertyDetailsService propertyDetails, ITenancyService tenancies, IRecordService records, IDocumentService documents)
{
    // ─── Buildings ──────────────────────────────────────────────

    [McpServerTool(Name = "search_buildings", Title = "Search buildings", ReadOnly = true, OpenWorld = false)]
    [Description("Find buildings by part of the name, street address, suburb or body corporate number. Returns building ids, shared utilities, access and manager. Leave query empty to list all.")]
    public async Task<object> SearchBuildings(
        [Description("Part of the name or address, e.g. '10 Example'. Case-insensitive.")] string? query = null,
        [Description("Maximum results (1-200, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var found = await buildings.SearchAsync(query, cancellationToken);
        return new { Total = found.Count, Buildings = found.Take(Math.Clamp(limit, 1, 200)) };
    }

    [McpServerTool(Name = "get_building", Title = "Get building details", ReadOnly = true, OpenWorld = false)]
    [Description("One building with its utilities, access, manager and all of its units with their property ids.")]
    public async Task<object> GetBuilding(
        [Description("Building id from search_buildings.")] int buildingId,
        CancellationToken cancellationToken = default) =>
        await buildings.GetAsync(buildingId, cancellationToken) ?? throw BuildingNotFound(buildingId);

    [McpServerTool(Name = "update_building", Title = "Update a building", Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Change information of a building. It is shared by every unit in the building. Only the given fields change; returns their values before and after.")]
    public async Task<object> UpdateBuilding(
        [Description("Building id from search_buildings.")] int buildingId,
        [Description("Building name.")] string? name = null,
        [Description("Street address without unit, e.g. '10 Example Street'. Unique.")] string? streetAddress = null,
        [Description("Suburb.")] string? suburb = null,
        [Description("Postcode.")] string? postcode = null,
        [Description("Body corporate number.")] string? bodyCorporateNumber = null,
        [Description("Building manager.")] string? managerName = null,
        [Description("Phone of the building manager.")] string? managerPhone = null,
        [Description("Email of the building manager.")] string? managerEmail = null,
        [Description("How cold water is supplied and billed.")] string? coldWater = null,
        [Description("How hot water is supplied and billed.")] string? hotWater = null,
        [Description("How power is supplied and billed.")] string? power = null,
        [Description("Internet.")] string? internet = null,
        [Description("Short code that follows the unit number in payment references.")] string? paymentReferenceCode = null,
        [Description("How to get into the building.")] string? accessNotes = null,
        [Description("Notes.")] string? notes = null,
        [Description("Where this information comes from.")] string? source = null,
        [Description("Day the information was checked, yyyy-MM-dd.")] string? verifiedOn = null,
        [Description("Fields that are empty on purpose, so that they no longer count as missing, separated by commas: coldWater, hotWater, power, paymentReferenceCode. Replaces the saved list.")] string? notApplicable = null,
        [Description("Names of fields to empty, e.g. ['notes']. Fields that are neither given nor listed here keep their value.")] string[]? clearFields = null,
        CancellationToken cancellationToken = default)
    {
        var input = ToInput<BuildingInputDto>(new()
        {
            [nameof(name)] = name, [nameof(streetAddress)] = streetAddress, [nameof(suburb)] = suburb,
            [nameof(postcode)] = postcode, [nameof(bodyCorporateNumber)] = bodyCorporateNumber,
            [nameof(managerName)] = managerName, [nameof(managerPhone)] = managerPhone,
            [nameof(managerEmail)] = managerEmail, [nameof(coldWater)] = coldWater, [nameof(hotWater)] = hotWater,
            [nameof(power)] = power, [nameof(internet)] = internet,
            [nameof(paymentReferenceCode)] = paymentReferenceCode, [nameof(accessNotes)] = accessNotes,
            [nameof(notes)] = notes, [nameof(source)] = source, [nameof(verifiedOn)] = verifiedOn, [nameof(notApplicable)] = notApplicable,
        }, clearFields);
        var before = await buildings.GetAsync(buildingId, cancellationToken) ?? throw BuildingNotFound(buildingId);
        var after = await Save(() => buildings.UpdateAsync(buildingId, input, cancellationToken: cancellationToken)) ?? throw BuildingNotFound(buildingId);
        return new { BuildingId = buildingId, after.StreetAddress, after.UnitCount, Changes = Changes<BuildingInputDto>(before, after) };
    }

    // ─── Room details ───────────────────────────────────────────

    [McpServerTool(Name = "update_property_details", Title = "Update room details", Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Change keys, access, unit, chattels or the building of one property. Read them with get_property first. Only the given fields change; returns their values before and after.")]
    public async Task<object> UpdatePropertyDetails(
        [Description("Property id from search_properties.")] int propertyId,
        [Description("Building id from search_buildings.")] int? buildingId = null,
        [Description("Unit number, e.g. '1A'.")] string? unitNumber = null,
        [Description("Room, Carpark or Storage.")] string? unitType = null,
        [Description("Kind of dwelling, e.g. apartment.")] string? dwellingType = null,
        [Description("Number of bedrooms.")] int? bedrooms = null,
        [Description("Maximum number of people.")] int? maxPersons = null,
        [Description("Door keys.")] string? doorKeys = null,
        [Description("Access tag or fob.")] string? accessTag = null,
        [Description("Letterbox number and key.")] string? letterbox = null,
        [Description("Carpark.")] string? carpark = null,
        [Description("Carpark remote.")] string? carparkRemote = null,
        [Description("Chattels, one per line.")] string? chattels = null,
        [Description("Only utilities that differ from the building.")] string? utilityOverrides = null,
        [Description("Payment reference. Leave unset when it is the unit number and the building code.")] string? paymentReference = null,
        [Description("Where this information comes from.")] string? source = null,
        [Description("Day the information was checked, yyyy-MM-dd.")] string? verifiedOn = null,
        [Description("Fields that are empty on purpose, so that they no longer count as missing, separated by commas: buildingId, doorKeys. Replaces the saved list.")] string? notApplicable = null,
        [Description("Names of fields to empty, e.g. ['notes']. Fields that are neither given nor listed here keep their value.")] string[]? clearFields = null,
        CancellationToken cancellationToken = default)
    {
        var input = ToInput<PropertyDetailsInputDto>(new()
        {
            [nameof(buildingId)] = buildingId, [nameof(unitNumber)] = unitNumber, [nameof(unitType)] = unitType,
            [nameof(dwellingType)] = dwellingType, [nameof(bedrooms)] = bedrooms, [nameof(maxPersons)] = maxPersons,
            [nameof(doorKeys)] = doorKeys, [nameof(accessTag)] = accessTag, [nameof(letterbox)] = letterbox,
            [nameof(carpark)] = carpark, [nameof(carparkRemote)] = carparkRemote, [nameof(chattels)] = chattels,
            [nameof(utilityOverrides)] = utilityOverrides, [nameof(paymentReference)] = paymentReference,
            [nameof(source)] = source, [nameof(verifiedOn)] = verifiedOn, [nameof(notApplicable)] = notApplicable,
        }, clearFields);
        var before = await propertyDetails.GetAsync(propertyId, cancellationToken) ?? throw PropertyNotFound(propertyId);
        var after = await Save(() => propertyDetails.UpdateAsync(propertyId, input, cancellationToken: cancellationToken)) ?? throw PropertyNotFound(propertyId);
        return new { PropertyId = propertyId, Changes = Changes<PropertyDetailsInputDto>(before, after) };
    }

    // ─── Tenancies ──────────────────────────────────────────────

    [McpServerTool(Name = "list_tenancies", Title = "List tenancies of a property", ReadOnly = true, OpenWorld = false)]
    [Description("All tenancies of one property, newest first, including past ones. Several can be Active at once: when the property is let in parts, or when a new one is signed before the old one has ended. Phone numbers and emails are in search_tenant_contacts.")]
    public async Task<object> ListTenancies(
        [Description("Property id from search_properties.")] int propertyId,
        CancellationToken cancellationToken = default)
    {
        var list = await tenancies.GetForPropertyAsync(propertyId, cancellationToken) ?? throw PropertyNotFound(propertyId);
        return new { list.Count, Tenancies = list };
    }

    [McpServerTool(Name = "list_expiring_tenancies", Title = "List expiring tenancies", ReadOnly = true, OpenWorld = false)]
    [Description("Active tenancies of managed properties that end within the given number of days, or whose end date has passed without being dealt with. daysLeft counts New Zealand days and is negative once the end date has passed.")]
    public async Task<object> ListExpiringTenancies(
        [Description("How many days ahead to look (0-366, default 90).")] int days = 90,
        CancellationToken cancellationToken = default)
    {
        if (days is < 0 or > 366) throw new McpException("days must be between 0 and 366.");
        var list = await tenancies.GetExpiringAsync(days, cancellationToken);
        return new { list.Count, Tenancies = list };
    }

    [McpServerTool(Name = "create_tenancy", Title = "Add a tenancy", Destructive = false, OpenWorld = false)]
    [Description("Add a tenancy to a property. Check list_tenancies first so that it is not added twice. It does not change other tenancies: set the previous one to Renewed or Ended with update_tenancy.")]
    public async Task<object> CreateTenancy(
        [Description("Property id from search_properties.")] int propertyId,
        [Description("Only when the property is let in parts, e.g. 'Unit 1'.")] string? subUnit = null,
        [Description("Names of the tenants.")] string? tenantNames = null,
        [Description("First day, yyyy-MM-dd.")] string? startDate = null,
        [Description("Last day, yyyy-MM-dd.")] string? endDate = null,
        [Description("True for a periodic tenancy, which goes on without an end date.")] bool? isPeriodic = null,
        [Description("Length in weeks.")] int? weeks = null,
        [Description("Weekly rent in NZD.")] decimal? weeklyRent = null,
        [Description("Bond in NZD.")] decimal? bond = null,
        [Description("Rent paid in advance in NZD.")] decimal? rentInAdvance = null,
        [Description("Draft, Active, Renewed or Ended. Default Draft.")] string? status = null,
        [Description("NotAsked, Waiting, Renewing or NotRenewing. Default NotAsked.")] string? renewalStatus = null,
        [Description("Path of the agreement inside the agreements folder, never absolute.")] string? documentPath = null,
        [Description("Notes.")] string? notes = null,
        [Description("Where this information comes from.")] string? source = null,
        [Description("Day the information was checked, yyyy-MM-dd.")] string? verifiedOn = null,
        [Description("Fields that are empty on purpose, so that they no longer count as missing, separated by commas: tenantNames, weeklyRent, bond, endDate. Replaces the saved list.")] string? notApplicable = null,
        CancellationToken cancellationToken = default)
    {
        var input = ToInput<TenancyInputDto>(new()
        {
            [nameof(subUnit)] = subUnit, [nameof(tenantNames)] = tenantNames, [nameof(startDate)] = startDate,
            [nameof(endDate)] = endDate, [nameof(weeks)] = weeks, [nameof(weeklyRent)] = weeklyRent,
            [nameof(bond)] = bond, [nameof(rentInAdvance)] = rentInAdvance, [nameof(status)] = status,
            [nameof(renewalStatus)] = renewalStatus, [nameof(documentPath)] = documentPath, [nameof(notes)] = notes,
            [nameof(source)] = source, [nameof(verifiedOn)] = verifiedOn, [nameof(notApplicable)] = notApplicable, [nameof(isPeriodic)] = isPeriodic,
        });
        return await Save(() => tenancies.CreateAsync(propertyId, input, cancellationToken)) ?? throw PropertyNotFound(propertyId);
    }

    [McpServerTool(Name = "update_tenancy", Title = "Update a tenancy", Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Change one tenancy, for example its renewalStatus, or its status once it has ended. Only the given fields change; returns their values before and after.")]
    public async Task<object> UpdateTenancy(
        [Description("Tenancy id from list_tenancies or list_expiring_tenancies.")] int tenancyId,
        [Description("Only when the property is let in parts, e.g. 'Unit 1'.")] string? subUnit = null,
        [Description("Names of the tenants.")] string? tenantNames = null,
        [Description("First day, yyyy-MM-dd.")] string? startDate = null,
        [Description("Last day, yyyy-MM-dd.")] string? endDate = null,
        [Description("True for a periodic tenancy, which goes on without an end date.")] bool? isPeriodic = null,
        [Description("Length in weeks.")] int? weeks = null,
        [Description("Weekly rent in NZD.")] decimal? weeklyRent = null,
        [Description("Bond in NZD.")] decimal? bond = null,
        [Description("Rent paid in advance in NZD.")] decimal? rentInAdvance = null,
        [Description("Draft, Active, Renewed or Ended.")] string? status = null,
        [Description("NotAsked, Waiting, Renewing or NotRenewing.")] string? renewalStatus = null,
        [Description("Path of the agreement inside the agreements folder, never absolute.")] string? documentPath = null,
        [Description("Notes.")] string? notes = null,
        [Description("Where this information comes from.")] string? source = null,
        [Description("Day the information was checked, yyyy-MM-dd.")] string? verifiedOn = null,
        [Description("Fields that are empty on purpose, so that they no longer count as missing, separated by commas: tenantNames, weeklyRent, bond, endDate. Replaces the saved list.")] string? notApplicable = null,
        [Description("Names of fields to empty, e.g. ['notes']. Fields that are neither given nor listed here keep their value.")] string[]? clearFields = null,
        CancellationToken cancellationToken = default)
    {
        var input = ToInput<TenancyInputDto>(new()
        {
            [nameof(subUnit)] = subUnit, [nameof(tenantNames)] = tenantNames, [nameof(startDate)] = startDate,
            [nameof(endDate)] = endDate, [nameof(weeks)] = weeks, [nameof(weeklyRent)] = weeklyRent,
            [nameof(bond)] = bond, [nameof(rentInAdvance)] = rentInAdvance, [nameof(status)] = status,
            [nameof(renewalStatus)] = renewalStatus, [nameof(documentPath)] = documentPath, [nameof(notes)] = notes,
            [nameof(source)] = source, [nameof(verifiedOn)] = verifiedOn, [nameof(notApplicable)] = notApplicable, [nameof(isPeriodic)] = isPeriodic,
        }, clearFields);
        var before = await tenancies.GetAsync(tenancyId, cancellationToken) ?? throw TenancyNotFound(tenancyId);
        var after = await Save(() => tenancies.UpdateAsync(tenancyId, input, cancellationToken: cancellationToken)) ?? throw TenancyNotFound(tenancyId);
        return new { TenancyId = tenancyId, after.PropertyId, Changes = Changes<TenancyInputDto>(before, after) };
    }

    // ─── Records ────────────────────────────────────────────────

    private const string Categories = "Rules, Notes, Payment, History, Utilities, Condition, Tenancy or Access.";

    [McpServerTool(Name = "search_records", Title = "Search notes and rules", ReadOnly = true, OpenWorld = false)]
    [Description("Find building rules, notes and office rules. Returns only titles and snippets; read the full text of the ones you need with get_record.")]
    public async Task<object> SearchRecords(
        [Description("Words that all have to be in the title, text or category.")] string? query = null,
        [Description(Categories)] RecordCategory? category = null,
        [Description("Everything that applies to one property: its own records, those of its tenancies and those of its building. Id from search_properties.")] int? propertyId = null,
        [Description("Only records of this building. Id from search_buildings.")] int? buildingId = null,
        [Description("Only records of this tenancy.")] int? tenancyId = null,
        [Description("Only records for the whole company.")] bool companyWide = false,
        [Description("Also archived records.")] bool includeArchived = false,
        [Description("Maximum results (1-200, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var found = await records.SearchAsync(new()
        {
            Query = query, Category = category, PropertyId = propertyId, BuildingId = buildingId, TenancyId = tenancyId,
            CompanyWide = companyWide, IncludeArchived = includeArchived,
        }, cancellationToken);
        return new
        {
            Total = found.Count,
            Categories = found.Where(r => r.Category != null).CountBy(r => r.Category.ToString()!).ToDictionary(),
            Records = found.Take(Math.Clamp(limit, 1, 200)),
        };
    }

    [McpServerTool(Name = "get_record", Title = "Read a note or rule", ReadOnly = true, OpenWorld = false)]
    [Description("One record with its full Markdown text, source and the day it was checked.")]
    public async Task<object> GetRecord(
        [Description("Record id from search_records.")] int recordId,
        CancellationToken cancellationToken = default) =>
        await records.GetAsync(recordId, cancellationToken) ?? throw RecordNotFound(recordId);

    [McpServerTool(Name = "save_record", Title = "Add or change a note or rule", Destructive = false, OpenWorld = false)]
    [Description("Without recordId a new record is added: search first so that it is not added twice. With recordId only the given fields change; body replaces the whole text, so read it with get_record first. Never store birthdays or identity document numbers. There is no delete: set isArchived.")]
    public async Task<object> SaveRecord(
        [Description("Record id from search_records. Leave out to add a new record.")] int? recordId = null,
        [Description("Title. Required for a new record.")] string? title = null,
        [Description("Full text in Markdown. Required for a new record.")] string? body = null,
        [Description(Categories)] string? category = null,
        [Description("The building it belongs to. Give at most one of buildingId, propertyId and tenancyId; none means the whole company. To move a record, also list the old one in clearFields.")] int? buildingId = null,
        [Description("The property it belongs to.")] int? propertyId = null,
        [Description("The tenancy it belongs to.")] int? tenancyId = null,
        [Description("Where this information comes from.")] string? source = null,
        [Description("Unique key of the original, e.g. its file path. Leave out for a record written here.")] string? sourceKey = null,
        [Description("Day the information was checked, yyyy-MM-dd.")] string? verifiedOn = null,
        [Description("True hides the record from lists and searches, false brings it back.")] bool? isArchived = null,
        [Description("Names of fields to empty, e.g. ['category']. Fields that are neither given nor listed here keep their value.")] string[]? clearFields = null,
        CancellationToken cancellationToken = default)
    {
        var input = ToInput<RecordInputDto>(new()
        {
            [nameof(title)] = title, [nameof(body)] = body, [nameof(category)] = category, [nameof(buildingId)] = buildingId,
            [nameof(propertyId)] = propertyId, [nameof(tenancyId)] = tenancyId, [nameof(source)] = source,
            [nameof(sourceKey)] = sourceKey, [nameof(verifiedOn)] = verifiedOn, [nameof(isArchived)] = isArchived,
        }, clearFields);
        if (recordId is not { } id) return new { RecordId = (await Save(() => records.CreateAsync(input, cancellationToken))).Id, Added = true };

        var before = await records.GetAsync(id, cancellationToken) ?? throw RecordNotFound(id);
        var after = await Save(() => records.UpdateAsync(id, input, cancellationToken: cancellationToken)) ?? throw RecordNotFound(id);
        // The text can be long, and the caller has just written it.
        return new { RecordId = id, Added = false, ChangedFields = Changes<RecordInputDto>(before, after).Select(c => c.Field) };
    }

    // ─── Documents ──────────────────────────────────────────────

    [McpServerTool(Name = "search_documents", Title = "Find where a file is kept", ReadOnly = true, OpenWorld = false)]
    [Description("The catalogue of agreements and other files: title, kind, date and the path inside the shared folder. The files themselves are not in Schedora and cannot be opened here.")]
    public async Task<object> SearchDocuments(
        [Description("Words that all have to be in the title or the path.")] string? query = null,
        [Description("Tenancy, Renewal, Bond, Rules, Registration, Report, Letter or Other.")] DocumentKind? kind = null,
        [Description("Documents of one property, of its tenancies and of its building. Id from search_properties.")] int? propertyId = null,
        [Description("Only documents of this building. Id from search_buildings.")] int? buildingId = null,
        [Description("Only documents of this tenancy.")] int? tenancyId = null,
        [Description("Also those that are archived.")] bool includeArchived = false,
        [Description("Maximum results (1-200, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var found = await documents.SearchAsync(
            new() { Query = query, Kind = kind, PropertyId = propertyId, BuildingId = buildingId, TenancyId = tenancyId, IncludeArchived = includeArchived }, cancellationToken);
        return new { Total = found.Count, Documents = found.Take(Math.Clamp(limit, 1, 200)) };
    }

    // ─── Helpers ────────────────────────────────────────────────

    public sealed record FieldChange(string Field, JsonNode? Before, JsonNode? After);

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static McpException BuildingNotFound(int id) => new($"Building {id} was not found.");
    private static McpException PropertyNotFound(int id) => new($"Property {id} was not found.");
    private static McpException RecordNotFound(int id) => new($"Record {id} was not found.");
    private static McpException TenancyNotFound(int id) => new($"Tenancy {id} was not found.");

    private static IEnumerable<string> FieldNames<TInput>() =>
        typeof(TInput).GetProperties().Select(p => JsonNamingPolicy.CamelCase.ConvertName(p.Name));

    /// <summary>
    /// Assistants often send null for a parameter they do not use, so null means left out here and
    /// emptying a field takes its name in clearFields.
    /// </summary>
    private static TInput ToInput<TInput>(Dictionary<string, object?> values, string[]? clearFields = null)
    {
        var given = values.Where(v => v.Value != null).ToDictionary();
        foreach (var name in clearFields ?? [])
        {
            var field = FieldNames<TInput>().FirstOrDefault(f => string.Equals(f, name.Trim(), StringComparison.OrdinalIgnoreCase))
                ?? throw new McpException($"clearFields: '{name}' is not a field. Fields: {string.Join(", ", FieldNames<TInput>())}.");
            if (!given.TryAdd(field, null))
                throw new McpException($"{field} is both given and listed in clearFields.");
        }

        try
        {
            return JsonSerializer.SerializeToNode(given, Json).Deserialize<TInput>(Json)!;
        }
        catch (JsonException ex)
        {
            throw new McpException($"{ex.Path?.TrimStart('$', '.')} has an invalid value. Dates are yyyy-MM-dd; see the parameter description for the allowed names.");
        }
    }

    private static async Task<T> Save<T>(Func<Task<T>> save)
    {
        try
        {
            return await save();
        }
        catch (ArgumentException ex)
        {
            throw new McpException(ex.Message);
        }
    }

    private static List<FieldChange> Changes<TInput>(object before, object after)
    {
        var (old, saved) = (JsonSerializer.SerializeToNode(before, Json)!, JsonSerializer.SerializeToNode(after, Json)!);
        return FieldNames<TInput>()
            .Where(field => !JsonNode.DeepEquals(old[field], saved[field]))
            .Select(field => new FieldChange(field, old[field]?.DeepClone(), saved[field]?.DeepClone()))
            .ToList();
    }
}
