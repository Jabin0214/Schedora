using InspectionApi.Data;
using InspectionApi.Mcp;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using ModelContextProtocol;
using ModelContextProtocol.Server;
using System.Text.Json;

namespace Backend.Tests;

public class McpServerTests
{
    private const string ValidKey = "0123456789abcdef0123456789abcdef";

    [Fact]
    public void SettingsAreDisabledWhenApiKeyMissing()
    {
        var settings = McpSettings.Load(Config(new Dictionary<string, string?>()));

        Assert.False(settings.Enabled);
        Assert.Equal("/mcp", settings.Path);
    }

    [Fact]
    public void SettingsRejectShortApiKey()
    {
        var ex = Assert.Throws<InvalidOperationException>(() =>
            McpSettings.Load(Config(new Dictionary<string, string?> { ["Mcp:ApiKey"] = "too-short" })));

        Assert.Contains("at least 32", ex.Message);
    }

    [Fact]
    public void SettingsEnableWithValidKeyAndNormalizePath()
    {
        var settings = McpSettings.Load(Config(new Dictionary<string, string?>
        {
            ["Mcp:ApiKey"] = ValidKey,
            ["Mcp:Path"] = "ai/mcp",
        }));

        Assert.True(settings.Enabled);
        Assert.Equal("/ai/mcp", settings.Path);
    }

    [Theory]
    [InlineData("Authorization", "Bearer " + ValidKey)]
    [InlineData("Authorization", "bearer " + ValidKey)]
    [InlineData("X-Api-Key", ValidKey)]
    public void ApiKeyIsReadFromSupportedHeaders(string header, string value)
    {
        var context = new DefaultHttpContext();
        context.Request.Headers[header] = value;

        Assert.Equal(ValidKey, McpApiKeyAuthenticationHandler.ReadPresentedKey(context.Request));
    }

    [Fact]
    public void ApiKeyComparisonRequiresExactMatch()
    {
        Assert.True(McpApiKeyAuthenticationHandler.KeysMatch(ValidKey, ValidKey));
        Assert.False(McpApiKeyAuthenticationHandler.KeysMatch(ValidKey + "x", ValidKey));
        Assert.False(McpApiKeyAuthenticationHandler.KeysMatch(string.Empty, ValidKey));
    }

    [Fact]
    public void DateTimesWithoutOffsetAreNewZealandLocalTime()
    {
        var summer = SchedoraMcpTools.ParseNzDateTime("2026-12-23T10:30", "scheduledAt");
        var winter = SchedoraMcpTools.ParseNzDateTime("2026-07-01 09:00", "scheduledAt");
        var explicitUtc = SchedoraMcpTools.ParseNzDateTime("2026-12-23T00:00:00Z", "scheduledAt");

        Assert.Equal(TimeSpan.FromHours(13), summer!.Value.Offset);
        Assert.Equal(new DateTimeOffset(2026, 12, 22, 21, 30, 0, TimeSpan.Zero), summer.Value.ToUniversalTime());
        Assert.Equal(TimeSpan.FromHours(12), winter!.Value.Offset);
        Assert.Equal(TimeSpan.Zero, explicitUtc!.Value.Offset);
        Assert.Null(SchedoraMcpTools.ParseNzDateTime(" ", "scheduledAt"));
        Assert.Throws<McpException>(() => SchedoraMcpTools.ParseNzDateTime("next tuesday", "scheduledAt"));
    }

    [Fact]
    public async Task SearchPropertiesMatchesAddressFragment()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        db.Properties.AddRange(
            new Property { Address = "12 Queen Street, Auckland" },
            new Property { Address = "5 Ponsonby Road, Ponsonby" });
        await db.SaveChangesAsync();

        var result = Serialize(await provider.GetRequiredService<SchedoraMcpTools>().SearchProperties("queen"));

        Assert.Equal(1, result.GetProperty("Count").GetInt32());
        Assert.Equal("12 Queen Street, Auckland", result.GetProperty("Properties")[0].GetProperty("Address").GetString());
    }

    [Fact]
    public async Task NewTaskFollowsTheBillingCycleUnlessTold()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var charged = new Property { Address = "1 Charged Street", BillingPolicy = BillingPolicy.ThreeMonthToggle };
        var isNew = new Property { Address = "2 New Street", BillingPolicy = BillingPolicy.ThreeMonthToggle };
        var free = new Property { Address = "3 Free Street", BillingPolicy = BillingPolicy.SixMonthFree };
        db.Properties.AddRange(charged, isNew, free);
        db.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine" });
        await db.SaveChangesAsync();
        db.InspectionRecords.AddRange(
            new InspectionRecord { PropertyId = charged.Id, Type = InspectionType.Routine, IsCharged = true, ExecutionDate = DateTimeOffset.UtcNow.AddDays(-90) },
            // A free viewing in between does not take a turn.
            new InspectionRecord { PropertyId = charged.Id, Type = (InspectionType)5, IsCharged = false, ExecutionDate = DateTimeOffset.UtcNow.AddDays(-5) });
        await db.SaveChangesAsync();
        var tools = provider.GetRequiredService<SchedoraMcpTools>();
        async Task<bool> Billable(int propertyId, bool? isBillable = null) =>
            Serialize(await tools.CreateTask(propertyId, 2, isBillable: isBillable)).GetProperty("Task").GetProperty("IsBillable").GetBoolean();

        Assert.False(await Billable(charged.Id));
        Assert.True(await Billable(isNew.Id));
        Assert.False(await Billable(free.Id));
        Assert.True(await Billable(charged.Id, isBillable: true));
    }

    [Fact]
    public async Task ScheduledTaskCannotBeGivenAWaitDateSilently()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = "12 Queen Street" };
        db.Properties.Add(property);
        db.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine" });
        await db.SaveChangesAsync();
        var task = new InspectionTask { PropertyId = property.Id, Type = InspectionType.Routine, ScheduledAt = DateTimeOffset.UtcNow };
        db.InspectionTasks.Add(task);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var tools = provider.GetRequiredService<SchedoraMcpTools>();

        await Assert.ThrowsAsync<McpException>(() => tools.UpdateTask(task.Id, waitUntil: "2027-01-20"));
        var updated = Serialize(await tools.UpdateTask(task.Id, clearSchedule: true, waitUntil: "2027-01-20"));
        Assert.Equal("2027-01-20", updated.GetProperty("Task").GetProperty("WaitUntil").GetString());
    }

    [Fact]
    public async Task SearchesFindOtherSpellingsOfAddressAndPhone()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = "12A/95 Queen St, Auckland Central" };
        db.Properties.AddRange(property, new Property { Address = "120 Queen Street, Auckland" });
        await db.SaveChangesAsync();
        db.TenantContacts.Add(new TenantContact { PropertyId = property.Id, SourceAddress = property.Address, Phone = "0211234567", Email = "a@example.com" });
        db.InspectionRecords.Add(new InspectionRecord { PropertyId = property.Id, ExecutionDate = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        var tools = provider.GetRequiredService<SchedoraMcpTools>();

        var found = Serialize(await tools.SearchProperties("12A/95 Queen Street Auckland"));
        Assert.Equal(1, found.GetProperty("Count").GetInt32());
        Assert.Equal(property.Id, found.GetProperty("Properties")[0].GetProperty("Id").GetInt32());
        Assert.Equal(1, Serialize(await tools.ListInspectionHistory(addressQuery: "95 queen street")).GetProperty("Count").GetInt32());
        Assert.Equal(1, Serialize(await tools.SearchTenantContacts("+64 21 123 4567")).GetProperty("Count").GetInt32());
        Assert.Equal(1, Serialize(await tools.SearchTenantContacts("95 queen street")).GetProperty("Count").GetInt32());
        Assert.Equal(0, Serialize(await tools.SearchTenantContacts("021 999")).GetProperty("Count").GetInt32());
    }

    [Fact]
    public async Task ListTasksFiltersByNewZealandDate()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = "12 Queen Street, Auckland" };
        db.Properties.Add(property);
        db.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine" });
        await db.SaveChangesAsync();
        db.InspectionTasks.AddRange(
            // 23 Dec 08:00 NZDT == 22 Dec 19:00 UTC: must count as 23 Dec.
            new InspectionTask { PropertyId = property.Id, Type = InspectionType.Routine, ScheduledAt = new DateTimeOffset(2026, 12, 22, 19, 0, 0, TimeSpan.Zero) },
            new InspectionTask { PropertyId = property.Id, Type = InspectionType.Routine, ScheduledAt = new DateTimeOffset(2026, 12, 24, 1, 0, 0, TimeSpan.Zero) },
            new InspectionTask { PropertyId = property.Id, Type = InspectionType.Routine, ScheduledAt = null });
        await db.SaveChangesAsync();

        var tools = provider.GetRequiredService<SchedoraMcpTools>();
        var result = Serialize(await tools.ListTasks("2026-12-23", "2026-12-23", includeUnscheduled: false));

        Assert.Equal(1, result.GetProperty("Count").GetInt32());
        var task = result.GetProperty("Tasks")[0];
        Assert.Equal("2026-12-23T08:00:00+13:00", task.GetProperty("ScheduledAt").GetString());
        Assert.Equal("Routine", task.GetProperty("Type").GetString());
    }

    [Fact]
    public async Task InactivePropertiesAndTheirTasksAreHiddenUnlessRequested()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var active = new Property { Address = "12 Queen Street", OwnerName = "Owner A" };
        var inactive = new Property { Address = "14 Queen Street", IsActive = false };
        db.Properties.AddRange(active, inactive);
        await db.SaveChangesAsync();
        db.InspectionTasks.AddRange(
            new InspectionTask { PropertyId = active.Id, Type = InspectionType.Routine },
            new InspectionTask { PropertyId = inactive.Id, Type = InspectionType.Routine });
        await db.SaveChangesAsync();
        var tools = provider.GetRequiredService<SchedoraMcpTools>();

        var found = Serialize(await tools.SearchProperties("queen"));
        Assert.Equal(1, found.GetProperty("Count").GetInt32());
        Assert.Equal("Owner A", found.GetProperty("Properties")[0].GetProperty("OwnerName").GetString());
        Assert.Equal(2, Serialize(await tools.SearchProperties("queen", includeInactive: true)).GetProperty("Count").GetInt32());

        var tasks = Serialize(await tools.ListTasks());
        Assert.Equal(1, tasks.GetProperty("Count").GetInt32());
        Assert.Equal(active.Id, tasks.GetProperty("Tasks")[0].GetProperty("PropertyId").GetInt32());
        Assert.Equal(1, Serialize(await tools.ListTasks(propertyId: inactive.Id)).GetProperty("Count").GetInt32());
    }

    [Fact]
    public async Task UnknownTaskReturnsToolError()
    {
        using var provider = CreateProvider();
        var tools = provider.GetRequiredService<SchedoraMcpTools>();

        var ex = await Assert.ThrowsAsync<McpException>(() => tools.UpdateTask(404, notes: "x"));
        Assert.Contains("404", ex.Message);
    }

    [Fact]
    public async Task WaitUntilCanBeSetChangedAndRemoved()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = "12 Queen Street, Auckland" };
        db.Properties.Add(property);
        db.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine" });
        await db.SaveChangesAsync();
        var tools = provider.GetRequiredService<SchedoraMcpTools>();
        static string? WaitUntil(object result) => Serialize(result).GetProperty("Task").GetProperty("WaitUntil").GetString();

        var created = await tools.CreateTask(property.Id, 2, waitUntil: "2027-01-05");
        Assert.Equal("2027-01-05", WaitUntil(created));
        var id = Serialize(created).GetProperty("Task").GetProperty("TaskId").GetInt32();

        Assert.Equal("2027-01-05", WaitUntil(await tools.UpdateTask(id, notes: "Tenant overseas")));
        Assert.Equal("2027-01-12", WaitUntil(await tools.UpdateTask(id, waitUntil: "2027-01-12")));
        Assert.Null(WaitUntil(await tools.UpdateTask(id, waitUntil: "")));
        await Assert.ThrowsAsync<McpException>(() => tools.UpdateTask(id, waitUntil: "next week"));
    }

    private static Dictionary<string, McpServerTool> RegisteredTools()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddMcpServer().WithTools<SchedoraMcpTools>().WithTools<PropertyHubMcpTools>();
        return services.BuildServiceProvider().GetServices<McpServerTool>().ToDictionary(t => t.ProtocolTool.Name);
    }

    private static string Parameters(McpServerTool tool) =>
        string.Join(",", tool.ProtocolTool.InputSchema.GetProperty("properties").EnumerateObject().Select(p => p.Name));

    [Fact]
    public void OriginalToolsKeepTheirNamesAndParameters()
    {
        var tools = RegisteredTools();
        var expected = new Dictionary<string, string>
        {
            ["search_properties"] = "query,limit,includeInactive",
            ["get_property"] = "propertyId,historyLimit",
            ["list_task_types"] = "",
            ["list_tasks"] = "fromDate,toDate,propertyId,includeUnscheduled",
            ["create_task"] = "propertyId,typeId,scheduledAt,isBillable,notes,waitUntil",
            ["update_task"] = "taskId,scheduledAt,clearSchedule,typeId,isBillable,notes,propertyId,waitUntil",
            ["complete_task"] = "taskId,executionDate,parkingFee",
            ["delete_task"] = "taskId",
            ["list_inspection_history"] = "fromDate,toDate,propertyId,addressQuery,limit",
            ["get_payroll_report"] = "fromDate,toDate",
            ["search_tenant_contacts"] = "query,limit",
            ["polish_inspection_notes"] = "notes,address,inspectionType,isBillable,outputMode",
        };

        foreach (var (name, parameters) in expected)
            Assert.Equal(parameters, Parameters(tools[name]));
    }

    [Fact]
    public void PropertyHubToolsSayWhetherTheyWriteAndNoneDeletes()
    {
        var readOnly = new[] { "search_buildings", "get_building", "list_tenancies", "list_expiring_tenancies", "search_records", "get_record", "search_documents" };
        var writing = new[] { "update_building", "update_property_details", "create_tenancy", "update_tenancy", "save_record" };
        var tools = RegisteredTools();

        Assert.Equal(12 + readOnly.Length + writing.Length, tools.Count);
        Assert.All(readOnly, name => Assert.True(tools[name].ProtocolTool.Annotations!.ReadOnlyHint));
        Assert.All(writing, name => Assert.NotEqual(true, tools[name].ProtocolTool.Annotations!.ReadOnlyHint));
        Assert.Equal(new[] { "delete_task" }, tools.Keys.Where(name => name.Contains("delete") || name.Contains("remove")));
    }

    [Theory]
    [InlineData("update_building", typeof(BuildingInputDto))]
    [InlineData("update_property_details", typeof(PropertyDetailsInputDto))]
    [InlineData("update_tenancy", typeof(TenancyInputDto))]
    [InlineData("create_tenancy", typeof(TenancyInputDto))]
    [InlineData("save_record", typeof(RecordInputDto))]
    public void WritingToolsCoverEveryField(string tool, Type input)
    {
        var parameters = Parameters(RegisteredTools()[tool]).Split(',');
        Assert.All(input.GetProperties(), p => Assert.Contains(JsonNamingPolicy.CamelCase.ConvertName(p.Name), parameters));
    }

    [Fact]
    public async Task UpdatesChangeOnlyGivenFieldsAndReturnBeforeAndAfter()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = "1A/10 Example Street" };
        var building = new Building { StreetAddress = "10 Example Street", HotWater = "Gas", Notes = "Old" };
        db.AddRange(property, building);
        await db.SaveChangesAsync();
        var tools = provider.GetRequiredService<PropertyHubMcpTools>();

        var result = Serialize(await tools.UpdateBuilding(building.Id, hotWater: "Electric", clearFields: ["notes"]));
        Assert.Equal(
            """[{"Field":"hotWater","Before":"Gas","After":"Electric"},{"Field":"notes","Before":"Old","After":null}]""",
            result.GetProperty("Changes").GetRawText());
        Assert.Equal("10 Example Street", building.StreetAddress);

        result = Serialize(await tools.UpdatePropertyDetails(property.Id, buildingId: building.Id, unitType: "Carpark"));
        Assert.Equal(
            $$"""[{"Field":"buildingId","Before":null,"After":{{building.Id}}},{"Field":"unitType","Before":"Room","After":"Carpark"}]""",
            result.GetProperty("Changes").GetRawText());

        var tenancy = Assert.IsType<TenancyDto>(await tools.CreateTenancy(
            property.Id, tenantNames: "Tenant A", endDate: "2027-04-04", weeklyRent: 500.5m, status: "Active"));
        result = Serialize(await tools.UpdateTenancy(tenancy.Id, renewalStatus: "Waiting"));
        Assert.Equal("""[{"Field":"renewalStatus","Before":"NotAsked","After":"Waiting"}]""", result.GetProperty("Changes").GetRawText());
        Assert.Equal(0, Serialize(await tools.UpdateTenancy(tenancy.Id)).GetProperty("Changes").GetArrayLength());
        var saved = await db.Tenancies.AsNoTracking().SingleAsync();
        Assert.Equal(("Tenant A", new DateOnly(2027, 4, 4), 500.5m), (saved.TenantNames, saved.EndDate!.Value, saved.WeeklyRent!.Value));
    }

    [Fact]
    public async Task PropertyHubToolsExplainWrongInput()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = "1A/10 Example Street" };
        db.Properties.Add(property);
        await db.SaveChangesAsync();
        var tools = provider.GetRequiredService<PropertyHubMcpTools>();
        async Task Fails(string message, Func<Task> call) =>
            Assert.Contains(message, (await Assert.ThrowsAsync<McpException>(call)).Message);

        await Fails("status", () => tools.CreateTenancy(property.Id, status: "Finished"));
        await Fails("endDate", () => tools.CreateTenancy(property.Id, endDate: "4/4/2027"));
        await Fails("before the start", () => tools.CreateTenancy(property.Id, startDate: "2027-04-04", endDate: "2027-04-03"));
        await Fails("Property 999", () => tools.CreateTenancy(999));
        await Fails("Property 999", () => tools.ListTenancies(999));
        await Fails("Building 999", () => tools.GetBuilding(999));
        await Fails("Tenancy 999", () => tools.UpdateTenancy(999, notes: "x"));
        await Fails("not a field", () => tools.UpdatePropertyDetails(property.Id, clearFields: ["propertyId"]));
        await Fails("both", () => tools.UpdatePropertyDetails(property.Id, carpark: "12", clearFields: ["carpark"]));
        await Fails("unitType", () => tools.UpdatePropertyDetails(property.Id, clearFields: ["unitType"]));
        await Fails("Record 999", () => tools.GetRecord(999));
        await Fails("Record 999", () => tools.SaveRecord(999, title: "x"));
        await Fails("category", () => tools.SaveRecord(title: "x", body: "y", category: "Birthdays"));
        await Fails("does not exist", () => tools.SaveRecord(title: "x", body: "y", buildingId: 999));
        Assert.Empty(db.Records);
        await Fails("days", () => tools.ListExpiringTenancies(-1));
        Assert.Empty(db.Tenancies);
        Assert.Empty(db.PropertyDetails);
    }

    [Fact]
    public async Task RecordsAreAddedFoundReadAndArchived()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = "1A/10 Example Street" };
        db.Properties.Add(property);
        await db.SaveChangesAsync();
        var tools = provider.GetRequiredService<PropertyHubMcpTools>();
        var text = new string('x', 5000) + " spare fob";

        var id = Serialize(await tools.SaveRecord(title: "Lobby", body: text, category: "Access", propertyId: property.Id)).GetProperty("RecordId").GetInt32();
        var found = Serialize(await tools.SearchRecords("fob", propertyId: property.Id));
        Assert.Equal(1, found.GetProperty("Total").GetInt32());
        Assert.Equal("""{"Access":1}""", found.GetProperty("Categories").GetRawText());
        Assert.True(found.GetRawText().Length < 1000);
        Assert.Equal(text, Assert.IsType<RecordDto>(await tools.GetRecord(id)).Body);

        var changed = Serialize(await tools.SaveRecord(id, isArchived: true, clearFields: ["category"]));
        Assert.Equal("""["category","isArchived"]""", changed.GetProperty("ChangedFields").GetRawText());
        Assert.Equal(0, Serialize(await tools.SearchRecords("fob")).GetProperty("Total").GetInt32());
    }

    [Fact]
    public async Task GetPropertyIncludesDetailsAndEveryActiveTenancy()
    {
        using var provider = CreateProvider();
        var db = provider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = "1A/10 Example Street" };
        db.Properties.Add(property);
        await db.SaveChangesAsync();
        db.AddRange(
            new PropertyDetails { PropertyId = property.Id, DoorKeys = "2 keys", Building = new Building { StreetAddress = "10 Example Street", Power = "Own meter" } },
            new Tenancy { PropertyId = property.Id, TenantNames = "Tenant A", Status = TenancyStatus.Active },
            new Tenancy { PropertyId = property.Id, TenantNames = "Tenant B", Status = TenancyStatus.Active },
            new Tenancy { PropertyId = property.Id, TenantNames = "Tenant Z", Status = TenancyStatus.Ended });
        await db.SaveChangesAsync();

        var result = Serialize(await provider.GetRequiredService<SchedoraMcpTools>().GetProperty(property.Id));
        Assert.Equal("2 keys", result.GetProperty("Details").GetProperty("DoorKeys").GetString());
        Assert.Equal("Own meter", result.GetProperty("Details").GetProperty("Building").GetProperty("Power").GetString());
        Assert.Equal(2, result.GetProperty("CurrentTenancies").GetArrayLength());

        var hub = provider.GetRequiredService<PropertyHubMcpTools>();
        Assert.Equal(3, Serialize(await hub.ListTenancies(property.Id)).GetProperty("Count").GetInt32());
        Assert.Equal(1, Serialize(await hub.SearchBuildings("example st")).GetProperty("Total").GetInt32());
    }

    private static IConfiguration Config(Dictionary<string, string?> values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values).Build();

    private static JsonElement Serialize(object value) =>
        JsonSerializer.SerializeToElement(value);

    private static ServiceProvider CreateProvider()
    {
        var dbName = Guid.NewGuid().ToString();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddDbContext<AppDbContext>(o => o.UseInMemoryDatabase(dbName));
        services.AddScoped<IInspectionTaskService, InspectionTaskService>();
        services.AddScoped<IReportService, ReportService>();
        services.AddSingleton<IAiInspectionService, UnavailableAiService>();
        services.AddScoped<IBuildingService, BuildingService>();
        services.AddScoped<IPropertyDetailsService, PropertyDetailsService>();
        services.AddScoped<ITenancyService, TenancyService>();
        services.AddScoped<IRecordService, RecordService>();
        services.AddScoped<IDocumentService, DocumentService>();
        services.AddScoped<SchedoraMcpTools>();
        services.AddScoped<PropertyHubMcpTools>();
        return services.BuildServiceProvider();
    }

    private sealed class UnavailableAiService : IAiInspectionService
    {
        public Task<InspectionApi.Models.DTOs.AiInspectionPolishResponseDto> PolishInspectionNotesAsync(
            InspectionApi.Models.DTOs.AiInspectionPolishRequestDto request,
            CancellationToken cancellationToken = default) =>
            throw new InvalidOperationException("AI API key is not configured.");
    }
}
