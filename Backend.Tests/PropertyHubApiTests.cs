using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using InspectionApi.Controllers;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Backend.Tests;

/// <summary>Calls the property hub endpoints over HTTP, with an in-memory database.</summary>
public sealed class PropertyHubApiTests : IAsyncLifetime
{
    private readonly Clock _clock = new();
    private readonly LogCollector _logs = new();
    private WebApplication _app = null!;
    private HttpClient _http = null!;
    private int _propertyId;

    private sealed class Clock : TimeProvider
    {
        // 2 Jan 2027, 11:30 in Auckland, still 1 Jan in UTC.
        public DateTimeOffset Now { get; set; } = DateTimeOffset.Parse("2027-01-01T22:30:00Z");
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class LogCollector : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = new();
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Information;
        public void Log<TState>(LogLevel level, EventId id, TState state, Exception? ex, Func<TState, Exception?, string> format) =>
            Lines.Enqueue($"{format(state, ex)} {ex}");
        public void Dispose() { }
    }

    private sealed class HeaderAuth(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync() => Task.FromResult(
            Request.Headers.ContainsKey("X-Test-User")
                ? AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(new ClaimsIdentity("Test")), "Test"))
                : AuthenticateResult.NoResult());
    }

    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders().AddProvider(_logs).AddFilter<LogCollector>(null, LogLevel.Information);
        var database = Guid.NewGuid().ToString();
        builder.Services.AddDbContext<AppDbContext>(options => options.UseInMemoryDatabase(database));
        builder.Services.AddSingleton<TimeProvider>(_clock);
        builder.Services.AddScoped<IBuildingService, BuildingService>();
        builder.Services.AddScoped<IPropertyDetailsService, PropertyDetailsService>();
        builder.Services.AddScoped<ITenancyService, TenancyService>();
        builder.Services.AddScoped<IMissingInfoService, MissingInfoService>();
        builder.Services.AddScoped<IRecordService, RecordService>();
        builder.Services.AddScoped<IDocumentService, DocumentService>();
        builder.Services.AddScoped<IPropertyHubImportService, PropertyHubImportService>();
        builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, HeaderAuth>("Test", _ => { });
        builder.Services.AddAuthorization();
        builder.Services.AddControllers().AddApplicationPart(typeof(BuildingsController).Assembly);
        _app = builder.Build();
        _app.UseAuthentication();
        _app.UseAuthorization();
        _app.MapControllers();
        await _app.StartAsync();

        _http = new HttpClient(new HttpClientHandler { UseProxy = false }) { BaseAddress = new Uri(_app.Urls.Single()) };
        _http.DefaultRequestHeaders.Add("X-Test-User", "yes");
        _propertyId = await AddProperty("1A/10 Example Street");
    }

    public async Task DisposeAsync()
    {
        _http.Dispose();
        await _app.DisposeAsync();
    }

    private async Task<int> AddProperty(string address, bool isActive = true)
    {
        using var scope = _app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var property = new Property { Address = address, IsActive = isActive };
        db.Properties.Add(property);
        await db.SaveChangesAsync();
        return property.Id;
    }

    private async Task<JsonElement> Send(HttpMethod method, string path, string? json = null, HttpStatusCode expected = HttpStatusCode.OK)
    {
        using var request = new HttpRequestMessage(method, path);
        if (json != null) request.Content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.SendAsync(request);
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == expected, $"{method} {path}: {(int)response.StatusCode} {body}");
        return JsonDocument.Parse(body).RootElement;
    }

    private Task<JsonElement> Get(string path, HttpStatusCode expected = HttpStatusCode.OK) => Send(HttpMethod.Get, path, null, expected);
    private Task<JsonElement> Post(string path, string json, HttpStatusCode expected = HttpStatusCode.OK) => Send(HttpMethod.Post, path, json, expected);
    private Task<JsonElement> Put(string path, string json, HttpStatusCode expected = HttpStatusCode.OK) => Send(HttpMethod.Put, path, json, expected);

    private async Task<int> AddTenancy(int propertyId, string endDate, string status = "Active") =>
        (await Post($"/api/properties/{propertyId}/tenancies", $$"""{"endDate":"{{endDate}}","status":"{{status}}"}""")).GetProperty("id").GetInt32();

    // ─── Sign-in ───

    [Theory]
    [InlineData("GET", "/api/buildings")]
    [InlineData("GET", "/api/buildings/1")]
    [InlineData("POST", "/api/buildings")]
    [InlineData("PUT", "/api/buildings/1")]
    [InlineData("GET", "/api/properties/1/details")]
    [InlineData("PUT", "/api/properties/1/details")]
    [InlineData("GET", "/api/properties/1/tenancies")]
    [InlineData("GET", "/api/tenancies/unrecorded-renewals")]
    [InlineData("POST", "/api/properties/1/tenancies")]
    [InlineData("PUT", "/api/tenancies/1")]
    [InlineData("GET", "/api/tenancies/expiring")]
    [InlineData("GET", "/api/documents")]
    [InlineData("GET", "/api/missing-info")]
    [InlineData("GET", "/api/records")]
    [InlineData("GET", "/api/records/1")]
    [InlineData("POST", "/api/records")]
    [InlineData("PUT", "/api/records/1")]
    [InlineData("GET", "/api/documents/1")]
    [InlineData("PUT", "/api/documents/1")]
    [InlineData("POST", "/api/property-hub/preview")]
    [InlineData("POST", "/api/property-hub/import")]
    public async Task RequiresSignIn(string method, string path)
    {
        _http.DefaultRequestHeaders.Remove("X-Test-User");
        using var request = new HttpRequestMessage(new HttpMethod(method), path) { Content = JsonContent.Create(new { }) };
        using var response = await _http.SendAsync(request);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    // ─── Buildings ───

    [Fact]
    public async Task BuildingIsCreatedFoundAndChangedFieldByField()
    {
        var created = await Post("/api/buildings", """{"name":" Example Tower ","streetAddress":"10 Example St","hotWater":"Gas","notes":"  ","verifiedOn":"2027-01-01"}""");
        var id = created.GetProperty("id").GetInt32();
        Assert.Equal("Example Tower", created.GetProperty("name").GetString());
        Assert.Equal(JsonValueKind.Null, created.GetProperty("notes").ValueKind);
        Assert.Equal("2027-01-01", created.GetProperty("verifiedOn").GetString());

        var updated = await Put($"/api/buildings/{id}", """{"power":"Own meter","hotWater":null}""");
        Assert.Equal("Own meter", updated.GetProperty("power").GetString());
        Assert.Equal(JsonValueKind.Null, updated.GetProperty("hotWater").ValueKind);
        Assert.Equal("Example Tower", updated.GetProperty("name").GetString());
        Assert.Equal("10 Example St", updated.GetProperty("streetAddress").GetString());
        // Its own address is not a duplicate.
        await Put($"/api/buildings/{id}", """{"streetAddress":"10 Example Street"}""");

        await Post("/api/buildings", """{"streetAddress":"5 Sample Road","suburb":"Testville"}""");
        foreach (var (query, count) in new[] { ("", 2), ("example street", 1), ("10 example st", 1), ("TESTVILLE", 1), ("nothing", 0), ("楼", 0) })
            Assert.Equal(count, (await Get($"/api/buildings?query={Uri.EscapeDataString(query)}")).GetArrayLength());
    }

    [Fact]
    public async Task BuildingListsItsUnitsInNumberOrder()
    {
        var id = (await Post("/api/buildings", """{"streetAddress":"10 Example Street"}""")).GetProperty("id").GetInt32();
        await Put($"/api/properties/{_propertyId}/details", $$"""{"buildingId":{{id}},"unitNumber":"10A"}""");
        var former = await AddProperty("2A/10 Example Street", isActive: false);
        await Put($"/api/properties/{former}/details", $$"""{"buildingId":{{id}},"unitNumber":"2A","unitType":"Carpark"}""");

        var building = await Get($"/api/buildings/{id}");
        Assert.Equal(2, building.GetProperty("unitCount").GetInt32());
        var units = building.GetProperty("units").EnumerateArray().ToList();
        Assert.Equal(new[] { "2A", "10A" }, units.Select(u => u.GetProperty("unitNumber").GetString()));
        Assert.Equal("Carpark", units[0].GetProperty("unitType").GetString());
        Assert.False(units[0].GetProperty("isActive").GetBoolean());
        Assert.Equal("1A/10 Example Street", units[1].GetProperty("propertyAddress").GetString());
        Assert.Equal(2, (await Get("/api/buildings"))[0].GetProperty("unitCount").GetInt32());
        Assert.Equal(2, (await Put($"/api/buildings/{id}", "{}")).GetProperty("unitCount").GetInt32());
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{"streetAddress":null}""")]
    [InlineData("""{"streetAddress":" , "}""")]
    [InlineData("""{"streetAddress":"5 Sample Road","postcode":"12345678901"}""")]
    [InlineData("""{"streetAddress":"5 Sample Road","verifiedOn":"01/01/2027"}""")]
    [InlineData("""{"streetAddress":"10 EXAMPLE ST."}""")]
    public async Task InvalidBuildingIsRejected(string json)
    {
        await Post("/api/buildings", """{"streetAddress":"10 Example Street"}""");
        await Post("/api/buildings", json, HttpStatusCode.BadRequest);
        Assert.Equal(1, (await Get("/api/buildings")).GetArrayLength());
    }

    [Fact]
    public async Task RejectedBuildingChangeKeepsTheSavedValues()
    {
        await Post("/api/buildings", """{"streetAddress":"10 Example Street"}""");
        var id = (await Post("/api/buildings", """{"streetAddress":"5 Sample Road","name":"Sample"}""")).GetProperty("id").GetInt32();
        await Put($"/api/buildings/{id}", """{"streetAddress":"10 example st","name":"Changed"}""", HttpStatusCode.BadRequest);
        await Put($"/api/buildings/{id}", """{"streetAddress":null}""", HttpStatusCode.BadRequest);
        var saved = await Get($"/api/buildings/{id}");
        Assert.Equal("Sample", saved.GetProperty("name").GetString());
        Assert.Equal("5 Sample Road", saved.GetProperty("streetAddress").GetString());
    }

    [Fact]
    public async Task UnknownBuildingIsNotFound()
    {
        await Get("/api/buildings/999", HttpStatusCode.NotFound);
        await Put("/api/buildings/999", """{"name":"x"}""", HttpStatusCode.NotFound);
    }

    // ─── Room details ───

    [Fact]
    public async Task DetailsAreEmptyUntilSavedAndKeepFieldsThatAreLeftOut()
    {
        var path = $"/api/properties/{_propertyId}/details";
        var empty = await Get(path);
        Assert.Equal(_propertyId, empty.GetProperty("propertyId").GetInt32());
        Assert.Equal(JsonValueKind.Null, empty.GetProperty("updatedAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, empty.GetProperty("building").ValueKind);

        var buildingId = (await Post("/api/buildings", """{"streetAddress":"10 Example Street","internet":"Fibre"}""")).GetProperty("id").GetInt32();
        var saved = await Put(path, $$"""{"buildingId":{{buildingId}},"unitNumber":"1A","bedrooms":2,"doorKeys":"2 keys"}""");
        Assert.Equal("Fibre", saved.GetProperty("building").GetProperty("internet").GetString());

        var updated = await Put(path, """{"doorKeys":null,"maxPersons":3}""");
        Assert.Equal(JsonValueKind.Null, updated.GetProperty("doorKeys").ValueKind);
        Assert.Equal(3, updated.GetProperty("maxPersons").GetInt32());
        Assert.Equal(2, updated.GetProperty("bedrooms").GetInt32());
        Assert.Equal("1A", updated.GetProperty("unitNumber").GetString());
        Assert.Equal(buildingId, updated.GetProperty("buildingId").GetInt32());

        var moved = await Put(path, """{"buildingId":null}""");
        Assert.Equal(JsonValueKind.Null, moved.GetProperty("building").ValueKind);
    }

    [Theory]
    [InlineData("""{"buildingId":999}""")]
    [InlineData("""{"bedrooms":-1}""")]
    [InlineData("""{"bedrooms":"two"}""")]
    [InlineData("""{"unitType":"Castle"}""")]
    [InlineData("""{"unitType":null}""")]
    [InlineData("""{"unitNumber":"123456789012345678901234567890123456789012345678901"}""")]
    public async Task InvalidDetailsAreRejected(string json)
    {
        var path = $"/api/properties/{_propertyId}/details";
        await Put(path, json, HttpStatusCode.BadRequest);
        Assert.Equal(JsonValueKind.Null, (await Get(path)).GetProperty("updatedAt").ValueKind);
    }

    [Fact]
    public async Task DetailsOfUnknownPropertyAreNotFound()
    {
        await Get("/api/properties/999/details", HttpStatusCode.NotFound);
        await Put("/api/properties/999/details", "{}", HttpStatusCode.NotFound);
    }

    // ─── Tenancies ───

    [Fact]
    public async Task TenancyIsCreatedAndChangedFieldByField()
    {
        var created = await Post($"/api/properties/{_propertyId}/tenancies",
            """{"tenantNames":"Tenant A","startDate":"2026-04-05","endDate":"2027-04-04","weeklyRent":500.50,"status":"Active","documentPath":"2026/example.pdf"}""");
        var id = created.GetProperty("id").GetInt32();
        Assert.Equal("NotAsked", created.GetProperty("renewalStatus").GetString());

        _clock.Now = _clock.Now.AddHours(1);
        var same = await Put($"/api/tenancies/{id}", """{"tenantNames":"Tenant A"}""");
        Assert.Equal(created.GetProperty("updatedAt").GetString(), same.GetProperty("updatedAt").GetString());

        var updated = await Put($"/api/tenancies/{id}", """{"renewalStatus":"Waiting","documentPath":null}""");
        Assert.NotEqual(created.GetProperty("updatedAt").GetString(), updated.GetProperty("updatedAt").GetString());
        Assert.Equal("Waiting", updated.GetProperty("renewalStatus").GetString());
        Assert.Equal(JsonValueKind.Null, updated.GetProperty("documentPath").ValueKind);
        Assert.Equal("Tenant A", updated.GetProperty("tenantNames").GetString());
        Assert.Equal("2027-04-04", updated.GetProperty("endDate").GetString());
        Assert.Equal(500.50m, updated.GetProperty("weeklyRent").GetDecimal());
        Assert.Equal("Active", updated.GetProperty("status").GetString());
    }

    [Fact]
    public async Task TenanciesAreListedNewestFirst()
    {
        foreach (var start in new[] { "2025-01-01", "2027-01-01", "2026-01-01" })
            await Post($"/api/properties/{_propertyId}/tenancies", $$"""{"startDate":"{{start}}","status":"Active"}""");
        var list = await Get($"/api/properties/{_propertyId}/tenancies");
        Assert.Equal(new[] { "2027-01-01", "2026-01-01", "2025-01-01" },
            list.EnumerateArray().Select(t => t.GetProperty("startDate").GetString()));
    }

    [Theory]
    [InlineData("""{"startDate":"2027-02-01","endDate":"2027-01-31"}""")]
    [InlineData("""{"startDate":"2027-02-30"}""")]
    [InlineData("""{"weeklyRent":-1}""")]
    [InlineData("""{"bond":100.001}""")]
    [InlineData("""{"status":"Unknown"}""")]
    [InlineData("""{"status":null}""")]
    [InlineData("""{"documentPath":"/Users/someone/example.pdf"}""")]
    [InlineData("""{"documentPath":"C:\\example.pdf"}""")]
    [InlineData("""{"documentPath":"../example.pdf"}""")]
    public async Task InvalidTenancyIsRejected(string json)
    {
        await Post($"/api/properties/{_propertyId}/tenancies", json, HttpStatusCode.BadRequest);
        Assert.Equal(0, (await Get($"/api/properties/{_propertyId}/tenancies")).GetArrayLength());
        var id = await AddTenancy(_propertyId, "2027-04-04");
        await Put($"/api/tenancies/{id}", json, HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task UnknownTenancyOrPropertyIsNotFound()
    {
        await Get("/api/properties/999/tenancies", HttpStatusCode.NotFound);
        await Post("/api/properties/999/tenancies", "{}", HttpStatusCode.NotFound);
        await Put("/api/tenancies/999", "{}", HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task PropertyWithTenancyCannotBeDeleted()
    {
        await AddTenancy(_propertyId, "2027-04-04", "Ended");
        await Send(HttpMethod.Delete, $"/api/properties/{_propertyId}", null, HttpStatusCode.BadRequest);
        await Get($"/api/properties/{_propertyId}");
    }

    [Fact]
    public async Task PropertyListShowsEveryActiveLeaseEndAndTheNextVisit()
    {
        await AddTenancy(_propertyId, "2026-06-01", "Ended");
        await AddTenancy(_propertyId, "2027-08-01");
        await AddTenancy(_propertyId, "2027-04-04");
        await AddProperty("2A/10 Example Street");
        using (var scope = _app.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            foreach (var day in new int?[] { 20, 10, null })
                db.InspectionTasks.Add(new InspectionTask
                {
                    PropertyId = _propertyId,
                    ScheduledAt = day == null ? null : new DateTimeOffset(2027, 1, day.Value, 0, 0, 0, TimeSpan.Zero),
                });
            await db.SaveChangesAsync();
        }

        var list = (await Get("/api/properties")).EnumerateArray().ToList();
        Assert.Equal(0, list[0].GetProperty("leaseEnds").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, list[0].GetProperty("nextInspectionAt").ValueKind);
        Assert.Equal(new[] { "2027-04-04", "2027-08-01" }, list[1].GetProperty("leaseEnds").EnumerateArray().Select(d => d.GetString()));
        Assert.StartsWith("2027-01-10", list[1].GetProperty("nextInspectionAt").GetString());
    }

    [Fact]
    public async Task ListsNameTheActiveTenanciesAndTheBuilding()
    {
        var building = (await Post("/api/buildings", """{"streetAddress":"10 Example Street","name":"Example Tower"}""")).GetProperty("id").GetInt32();
        await Put($"/api/properties/{_propertyId}/details", $$"""{"buildingId":{{building}}}""");
        foreach (var tenancy in new[]
                 {
                     """{"status":"Active","tenantNames":"Tenant C"}""",
                     """{"status":"Active","tenantNames":"Tenant B","endDate":"2027-08-01"}""",
                     """{"status":"Active","tenantNames":"Robin Example","subUnit":"Unit 1","endDate":"2027-04-04"}""",
                     """{"status":"Ended","tenantNames":"Gone","endDate":"2026-04-04"}""",
                 })
            await Post($"/api/properties/{_propertyId}/tenancies", tenancy);
        using (var scope = _app.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.TenantContacts.Add(new TenantContact { PropertyId = _propertyId, SourceAddress = "x", Phone = "021 000 001" });
            db.TenantContacts.Add(new TenantContact { PropertyId = _propertyId, SourceAddress = "x", Phone = "021 000 002", IsFormer = true });
            await db.SaveChangesAsync();
        }

        static string?[] Names(JsonElement owner) =>
            owner.GetProperty("activeTenancies").EnumerateArray().Select(t => t.GetProperty("tenantNames").GetString()).ToArray();
        var expected = new[] { "Robin Example", "Tenant B", "Tenant C" };
        var property = (await Get("/api/properties"))[0];
        Assert.Equal(expected, Names(property));
        Assert.Equal("Unit 1", property.GetProperty("activeTenancies")[0].GetProperty("subUnit").GetString());
        Assert.Equal("Example Tower", property.GetProperty("buildingName").GetString());
        Assert.Equal(expected, Names((await Get($"/api/buildings/{building}")).GetProperty("units")[0]));

        // The former tenant's number is not an answer to the name of a current one.
        var found = Assert.Single((await Get("/api/tenantcontacts?search=example%20ROBIN")).EnumerateArray());
        Assert.Equal("021 000 001", found.GetProperty("phone").GetString());
        Assert.Equal(0, (await Get("/api/tenantcontacts?search=gone")).GetArrayLength());
    }

    // ─── Changes by two people ───

    [Theory]
    [InlineData("details")]
    [InlineData("building")]
    [InlineData("tenancy")]
    public async Task ChangeBasedOnAnOlderVersionIsRefused(string record)
    {
        var path = record switch
        {
            "details" => $"/api/properties/{_propertyId}/details",
            "building" => $"/api/buildings/{(await Post("/api/buildings", """{"streetAddress":"10 Example Street"}""")).GetProperty("id").GetInt32()}",
            _ => $"/api/tenancies/{(await Post($"/api/properties/{_propertyId}/tenancies", "{}")).GetProperty("id").GetInt32()}",
        };
        // The clock stands still: the version has to move all the same.
        var first = (await Put(path, """{"source":"First"}""")).GetProperty("updatedAt").GetString();
        var second = (await Put(path, $$"""{"source":"Second","expectedUpdatedAt":"{{first}}"}""")).GetProperty("updatedAt").GetString();
        Assert.NotEqual(first, second);

        var refused = await Put(path, $$"""{"source":"Third","expectedUpdatedAt":"{{first}}"}""", HttpStatusCode.Conflict);
        Assert.Contains("someone else", refused.GetProperty("message").GetString());
        await Put(path, """{"source":"Third","expectedUpdatedAt":null}""", HttpStatusCode.Conflict);

        // Left out, it is not compared.
        var saved = await Put(path, """{"verifiedOn":"2027-01-02"}""");
        Assert.Equal("Second", saved.GetProperty("source").GetString());
    }

    [Fact]
    public async Task FirstDetailsCanExpectThatNothingIsRecorded()
    {
        var path = $"/api/properties/{_propertyId}/details";
        await Put(path, """{"doorKeys":"1 key","expectedUpdatedAt":"2027-01-01T00:00:00Z"}""", HttpStatusCode.Conflict);
        await Put(path, """{"doorKeys":"1 key","expectedUpdatedAt":null}""");
        await Put(path, """{"doorKeys":"2 keys","expectedUpdatedAt":null}""", HttpStatusCode.Conflict);
        Assert.Equal("1 key", (await Get(path)).GetProperty("doorKeys").GetString());
    }

    /// <summary>Lets someone else save at the last moment: after the record was read and checked, before it is stored.</summary>
    private sealed class ClockThat(Func<Task> atFirstUse) : TimeProvider
    {
        private bool _used;
        public override DateTimeOffset GetUtcNow()
        {
            if (!_used)
            {
                _used = true;
                atFirstUse().GetAwaiter().GetResult();
            }
            return DateTimeOffset.Parse("2027-01-01T22:30:00Z");
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ChangeAtTheLastMomentIsNoticed(bool isExpected)
    {
        var created = await Post($"/api/properties/{_propertyId}/tenancies", """{"tenantNames":"Tenant A"}""");
        var path = $"/api/tenancies/{created.GetProperty("id").GetInt32()}";
        using var scope = _app.Services.CreateScope();
        var service = new TenancyService(scope.ServiceProvider.GetRequiredService<AppDbContext>(),
            new ClockThat(() => Put(path, """{"notes":"Theirs","weeks":26}""")));
        var change = () => service.UpdateAsync(created.GetProperty("id").GetInt32(), new TenancyInputDto { Weeks = 52 },
            isExpected ? created.GetProperty("updatedAt").GetDateTimeOffset() : default(Optional<DateTimeOffset?>));

        if (isExpected) await Assert.ThrowsAsync<ChangedMeanwhileException>(change);
        else await change();
        var saved = (await Get($"/api/properties/{_propertyId}/tenancies"))[0];
        Assert.Equal("Theirs", saved.GetProperty("notes").GetString());
        Assert.Equal(isExpected ? 26 : 52, saved.GetProperty("weeks").GetInt32());
    }

    [Fact]
    public async Task NullCharacterInTextIsInvalid()
    {
        await Post("/api/buildings", """{"streetAddress":"10 Example\u0000 Street"}""", HttpStatusCode.BadRequest);
        await Put($"/api/properties/{_propertyId}/details", """{"doorKeys":"\u0000"}""", HttpStatusCode.BadRequest);
        await Post($"/api/properties/{_propertyId}/tenancies", """{"notes":"a\u0000b"}""", HttpStatusCode.BadRequest);
    }

    // ─── Expiring tenancies ───

    private async Task<Dictionary<int, int>> Expiring(string query = "") =>
        (await Get($"/api/tenancies/expiring{query}")).EnumerateArray()
            .ToDictionary(t => t.GetProperty("id").GetInt32(), t => t.GetProperty("daysLeft").GetInt32());

    [Fact]
    public async Task ExpiringListHoldsOverdueAndSoonActiveTenanciesOfManagedProperties()
    {
        // Today is 2 January in New Zealand; day 90 is 2 April.
        var overdue = await AddTenancy(_propertyId, "2026-12-01");
        var today = await AddTenancy(_propertyId, "2027-01-02");
        var day90 = await AddTenancy(_propertyId, "2027-04-02");
        var day91 = await AddTenancy(_propertyId, "2027-04-03");
        foreach (var status in new[] { "Draft", "Renewed", "Ended" })
            await AddTenancy(_propertyId, "2027-01-02", status);
        await AddTenancy(await AddProperty("2A/10 Example Street", isActive: false), "2027-01-02");
        await Post($"/api/properties/{_propertyId}/tenancies", """{"status":"Active"}""");

        Assert.Equal(new Dictionary<int, int> { [overdue] = -32, [today] = 0, [day90] = 90 }, await Expiring());
        Assert.Equal(new[] { overdue, today, day90, day91 }, (await Expiring("?days=91")).Keys);
        Assert.Equal(new[] { overdue, today }, (await Expiring("?days=0")).Keys);
        Assert.Equal("1A/10 Example Street", (await Get("/api/tenancies/expiring"))[0].GetProperty("propertyAddress").GetString());
    }

    [Theory]
    // Daylight saving ends on 4 April 2027 (UTC+13 to +12) and starts on 26 September 2027.
    [InlineData("2027-04-03T10:59:00Z", "2027-04-03", 0)]
    [InlineData("2027-04-03T11:00:00Z", "2027-04-04", 0)]
    [InlineData("2027-04-04T11:59:00Z", "2027-04-05", 1)]
    [InlineData("2027-04-04T12:00:00Z", "2027-04-05", 0)]
    [InlineData("2027-09-25T11:59:00Z", "2027-09-26", 1)]
    [InlineData("2027-09-25T12:00:00Z", "2027-09-26", 0)]
    [InlineData("2027-09-26T10:59:00Z", "2027-09-27", 1)]
    [InlineData("2027-09-26T11:00:00Z", "2027-09-27", 0)]
    public async Task DaysLeftFollowsTheNewZealandDay(string now, string endDate, int expected)
    {
        _clock.Now = DateTimeOffset.Parse(now);
        var id = await AddTenancy(_propertyId, endDate);
        Assert.Equal(expected, (await Expiring())[id]);
    }

    [Theory]
    [InlineData("-1")]
    [InlineData("367")]
    [InlineData("soon")]
    public async Task InvalidDaysAreRejected(string days) =>
        await Get($"/api/tenancies/expiring?days={days}", HttpStatusCode.BadRequest);

    private Task<int> AddPart(string? subUnit, string? start, string end, string status = "Active", int? propertyId = null) =>
        AddFrom(propertyId ?? _propertyId, JsonSerializer.Serialize(new { subUnit, startDate = start, endDate = end, status }));

    private async Task<int> AddFrom(int propertyId, string json) =>
        (await Post($"/api/properties/{propertyId}/tenancies", json)).GetProperty("id").GetInt32();

    [Theory]
    [InlineData(null, "2027-01-11", "Active", "2027-01-11")]
    [InlineData("unit 1", "2026-12-20", "Active", "2026-12-20")] // Overlaps for a few days.
    [InlineData("Unit 2", "2027-01-11", "Active", null)] // Another part of the property.
    [InlineData("Unit 1", "2026-06-01", "Active", null)] // A flatmate.
    [InlineData("Unit 1", "2027-01-11", "Draft", null)]
    [InlineData("Unit 1", "2027-01-11", "Ended", null)]
    public async Task ExpiringListNamesTheStartOfTheNextTenancy(string? subUnit, string start, string status, string? expected)
    {
        var id = await AddPart("Unit 1", "2026-01-11", "2027-01-10");
        await AddPart(subUnit, start, "2028-01-10", status);
        var row = (await Get("/api/tenancies/expiring")).EnumerateArray().Single(t => t.GetProperty("id").GetInt32() == id);
        Assert.Equal(expected, row.GetProperty("nextTenancyStart").GetString());
    }

    [Fact]
    public async Task RenewalStaysListedUntilTheNextTenancyIsRecordedOrItIsSetToEnded()
    {
        async Task<int[]> Unrecorded() => (await Get("/api/tenancies/unrecorded-renewals")).EnumerateArray()
            .Select(t => t.GetProperty("id").GetInt32()).ToArray();

        var first = await AddPart("Unit 1", "2026-01-11", "2027-01-10", "Renewed");
        var second = await AddPart("Unit 2", "2026-01-12", "2027-01-11", "Renewed");
        await AddPart(null, "2026-01-11", "2027-01-10", "Renewed", await AddProperty("2A/10 Example Street", isActive: false));
        await AddPart("Unit 2", "2026-03-01", "2027-03-01"); // Side by side with the second one.
        Assert.Equal(new[] { first, second }, await Unrecorded());

        await AddPart("Unit 1", "2027-01-11", "2028-01-10", "Draft");
        Assert.Equal(new[] { second }, await Unrecorded());

        await Put($"/api/tenancies/{second}", """{"status":"Ended"}""");
        Assert.Empty(await Unrecorded());
    }

    // ─── Import (the rules are tested in PropertyHubImportTests) ───

    private async Task<(HttpStatusCode Status, JsonElement Body)> Upload(string action, string json)
    {
        using var form = new MultipartFormDataContent { { new StringContent(json), "file", "property-hub.json" } };
        using var response = await _http.PostAsync($"/api/property-hub/{action}", form);
        return (response.StatusCode, JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement);
    }

    [Fact]
    public async Task ImportFileIsPreviewedThenSaved()
    {
        const string file = """{"version":1,"buildings":[{"streetAddress":"10 Example Street","managerName":"PRIVATE"}],"tenancies":[{"propertyAddress":"99 Unknown Road","tenantNames":"PRIVATE"}]}""";

        var (status, preview) = await Upload("preview", file);
        Assert.Equal(HttpStatusCode.OK, status);
        Assert.False(preview.GetProperty("saved").GetBoolean());
        Assert.Equal(1, preview.GetProperty("buildings").GetProperty("new").GetInt32());
        Assert.Equal("99 Unknown Road", preview.GetProperty("problems")[0].GetProperty("address").GetString());
        Assert.Equal(0, (await Get("/api/buildings")).GetArrayLength());

        Assert.True((await Upload("import", file)).Body.GetProperty("saved").GetBoolean());
        Assert.Equal(1, (await Get("/api/buildings")).GetArrayLength());
        Assert.DoesNotContain(_logs.Lines, line => line.Contains("PRIVATE") || line.Contains("Unknown Road"));

        (status, var error) = await Upload("import", """{"version":2}""");
        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Contains("version", error.GetProperty("message").GetString());
        await Post("/api/property-hub/import", "{}", HttpStatusCode.BadRequest);
    }

    // ─── Privacy ───

    [Fact]
    public async Task LogsHoldNoTenantInformation()
    {
        var path = $"/api/properties/{_propertyId}/tenancies";
        await Post("/api/buildings", """{"streetAddress":"10 Example Street","managerName":"PRIVATE"}""");
        await Post("/api/buildings", """{"streetAddress":"10 Example Street","managerName":"PRIVATE"}""", HttpStatusCode.BadRequest);
        await Post(path, """{"tenantNames":"PRIVATE","notes":"PRIVATE"}""");
        await Post(path, """{"tenantNames":"PRIVATE","bond":-1}""", HttpStatusCode.BadRequest);
        await Post(path, """{"tenantNames":"PRIVATE","status":"PRIVATE"}""", HttpStatusCode.BadRequest);
        await Put($"/api/properties/{_propertyId}/details", """{"doorKeys":"PRIVATE"}""");

        Assert.NotEmpty(_logs.Lines);
        Assert.DoesNotContain(_logs.Lines, line => line.Contains("PRIVATE") || line.Contains("Example Street"));
    }

    // ─── Records ───

    private static string Titles(JsonElement records) => string.Join(", ", records.EnumerateArray().Select(r => r.GetProperty("title").GetString()));

    [Fact]
    public async Task RecordsAreKeptSearchedAndArchived()
    {
        var building = (await Post("/api/buildings", """{"streetAddress":"10 Example Street"}""")).GetProperty("id").GetInt32();
        await Put($"/api/properties/{_propertyId}/details", $$"""{"buildingId":{{building}}}""");
        var tenancy = await AddTenancy(_propertyId, "2027-04-04");
        var other = await AddProperty("2B/10 Example Street");
        async Task<int> Add(string title, string link, string rest = "") =>
            (await Post("/api/records", $$"""{"title":"{{title}}","body":"Text about {{title}}"{{link}}{{rest}}}""")).GetProperty("id").GetInt32();
        var office = await Add("Office", "", ""","category":"Rules" """);
        await Add("Tower", $",\"buildingId\":{building}", ""","category":"Access" """);
        await Add("Room", $",\"propertyId\":{_propertyId}");
        await Add("Lease", $",\"tenancyId\":{tenancy}");
        await Add("Neighbour", $",\"propertyId\":{other}");

        Assert.Equal("Tower, Lease, Room", Titles(await Get($"/api/records?propertyId={_propertyId}")));
        Assert.Equal("Tower", Titles(await Get($"/api/records?buildingId={building}")));
        Assert.Equal("Lease", Titles(await Get($"/api/records?tenancyId={tenancy}")));
        Assert.Equal("Office", Titles(await Get("/api/records?companyWide=true")));
        Assert.Equal("Tower", Titles(await Get("/api/records?category=Access")));
        Assert.Equal("Office", Titles(await Get("/api/records?query=RULE%20office")));
        Assert.Equal("", Titles(await Get("/api/records?query=office%20tower")));
        await Get("/api/records?category=Birthdays", HttpStatusCode.BadRequest);

        // Left out keeps, null clears, and the version is checked.
        var saved = await Get($"/api/records/{office}");
        Assert.StartsWith("schedora:", saved.GetProperty("sourceKey").GetString());
        var version = saved.GetProperty("updatedAt").GetRawText();
        _clock.Now = _clock.Now.AddMinutes(1);
        var changed = await Put($"/api/records/{office}", $$"""{"category":null,"body":"New","expectedUpdatedAt":{{version}}}""");
        Assert.Equal(("Office", "New", JsonValueKind.Null),
            (changed.GetProperty("title").GetString(), changed.GetProperty("body").GetString(), changed.GetProperty("category").ValueKind));
        Assert.Equal(saved.GetProperty("sourceKey").GetString(), changed.GetProperty("sourceKey").GetString());
        await Put($"/api/records/{office}", $$"""{"body":"Newer","expectedUpdatedAt":{{version}}}""", HttpStatusCode.Conflict);

        await Put($"/api/records/{office}", """{"isArchived":true}""");
        Assert.Equal("", Titles(await Get("/api/records?companyWide=true")));
        Assert.Equal("Office", Titles(await Get("/api/records?companyWide=true&includeArchived=true")));
        await Get("/api/records/999", HttpStatusCode.NotFound);
        await Put("/api/records/999", "{}", HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DocumentsAreChangedAndArchived()
    {
        int id;
        using (var scope = _app.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var document = new Document { PropertyId = _propertyId, Title = "Agreement", FilePath = "a.pdf", Kind = DocumentKind.Tenancy };
            db.Documents.AddRange(document, new Document { PropertyId = _propertyId, Title = "Other", FilePath = "b.pdf" });
            await db.SaveChangesAsync();
            id = document.Id;
        }
        var version = (await Get($"/api/documents/{id}")).GetProperty("updatedAt").GetRawText();
        _clock.Now = _clock.Now.AddMinutes(1);
        var changed = await Put($"/api/documents/{id}",
            $$"""{"title":"Agreement 2026","kind":"Renewal","documentDate":"2026-04-01","filePath":" New/租约 #1.pdf ","expectedUpdatedAt":{{version}}}""");
        Assert.Equal(("Agreement 2026", "Renewal", "2026-04-01", "New/租约 #1.pdf"),
            (changed.GetProperty("title").GetString(), changed.GetProperty("kind").GetString(), changed.GetProperty("documentDate").GetString(), changed.GetProperty("filePath").GetString()));
        await Put($"/api/documents/{id}", $$"""{"title":"Later","expectedUpdatedAt":{{version}}}""", HttpStatusCode.Conflict);

        foreach (var input in new[] { """{"filePath":"b.pdf"}""", """{"filePath":"/b.pdf"}""", """{"filePath":"c\nd.pdf"}""", """{"filePath":null}""", """{"title":" "}""", """{"kind":"Passport"}""" })
            await Put($"/api/documents/{id}", input, HttpStatusCode.BadRequest);

        await Put($"/api/documents/{id}", """{"isArchived":true}""");
        string Titles(JsonElement list) => string.Join(", ", list.EnumerateArray().Select(d => d.GetProperty("title").GetString()));
        Assert.Equal("Other", Titles(await Get($"/api/documents?propertyId={_propertyId}")));
        Assert.Equal("Agreement 2026, Other", Titles(await Get($"/api/documents?propertyId={_propertyId}&includeArchived=true")));
        await Put($"/api/documents/{id}", """{"isArchived":false}""");
        Assert.Equal("Agreement 2026, Other", Titles(await Get($"/api/documents?propertyId={_propertyId}")));
        await Get("/api/documents/999", HttpStatusCode.NotFound);
        await Put("/api/documents/999", "{}", HttpStatusCode.NotFound);
    }

    [Theory]
    [InlineData("""{"body":"x"}""")]
    [InlineData("""{"title":"x"}""")]
    [InlineData("""{"title":"x","body":" "}""")]
    [InlineData("""{"title":"x","body":"y","category":"Birthdays"}""")]
    [InlineData("""{"title":"x","body":"y","buildingId":999}""")]
    [InlineData("""{"title":"x","body":"y","propertyId":999}""")]
    [InlineData("""{"title":"x","body":"y","tenancyId":999}""")]
    [InlineData("""{"title":"x","body":"y","propertyId":PROPERTY,"buildingId":BUILDING}""")]
    [InlineData("""{"title":"x","body":"y","sourceKey":"taken"}""")]
    public async Task UnusableRecordIsRefused(string json)
    {
        var building = (await Post("/api/buildings", """{"streetAddress":"10 Example Street"}""")).GetProperty("id").GetInt32();
        await Post("/api/records", """{"title":"First","body":"x","sourceKey":"taken"}""");
        await Post("/api/records", json.Replace("PROPERTY", $"{_propertyId}").Replace("BUILDING", $"{building}"), HttpStatusCode.BadRequest);
        Assert.Equal("First", Titles(await Get("/api/records")));
    }

    [Fact]
    public async Task RecordTextHasALimitAndItsSnippetShowsTheFoundWord()
    {
        await Post("/api/records", $$"""{"title":"x","body":"{{new string('a', 100_001)}}"}""", HttpStatusCode.BadRequest);
        await Post("/api/records", $$"""{"title":"Long","body":"{{new string('a', 3000)}} the spare fob {{new string('b', 3000)}}"}""");
        var snippet = (await Get("/api/records?query=FOB"))[0].GetProperty("snippet").GetString()!;
        Assert.Contains("spare fob", snippet);
        Assert.InRange(snippet.Length, 100, 210);
    }

    // ─── Missing information ───

    private async Task<string> Missing()
    {
        var found = await Get("/api/missing-info");
        static string Names(JsonElement e, string name) => string.Join(",", e.GetProperty(name).EnumerateArray().Select(n => n.GetString()));
        return string.Join("\n", found.EnumerateArray().Select(e =>
            $"{e.GetProperty("kind").GetString()} {e.GetProperty("title").GetString()}: {Names(e, "missing")} / {Names(e, "notApplicable")}"));
    }

    [Fact]
    public async Task MissingFieldsAreListedUntilFilledOrMarked()
    {
        var unmanaged = await AddProperty("9 Former Road", isActive: false);
        await Post($"/api/properties/{unmanaged}/tenancies", """{"status":"Active"}""");
        await Post("/api/buildings", """{"streetAddress":"77 Empty Street"}""");
        Assert.Equal("Property 1A/10 Example Street: buildingId,doorKeys / ", await Missing());

        var building = (await Post("/api/buildings", """{"streetAddress":"10 Example Street","hotWater":"Gas"}""")).GetProperty("id").GetInt32();
        await Put($"/api/properties/{_propertyId}/details", $$"""{"buildingId":{{building}},"doorKeys":"2 keys"}""");
        await Post($"/api/properties/{_propertyId}/tenancies", """{"status":"Ended"}""");
        var tenancy = (await Post($"/api/properties/{_propertyId}/tenancies", """{"status":"Active","tenantNames":"Tenant A","weeklyRent":0}""")).GetProperty("id").GetInt32();
        Assert.Equal("Building 10 Example Street: coldWater,power,paymentReferenceCode / \nTenancy 1A/10 Example Street: bond,endDate / ", await Missing());

        await Put($"/api/buildings/{building}", """{"coldWater":"Included","notApplicable":"power, paymentReferenceCode"}""");
        await Put($"/api/tenancies/{tenancy}", """{"isPeriodic":true,"bond":2000}""");
        Assert.Equal("Building 10 Example Street:  / power,paymentReferenceCode", await Missing());

        // A value wins over the mark, and the mark can be taken off.
        await Put($"/api/buildings/{building}", """{"power":"Own meter"}""");
        Assert.Equal("Building 10 Example Street:  / paymentReferenceCode", await Missing());
        await Put($"/api/buildings/{building}", """{"notApplicable":null}""");
        Assert.Equal("Building 10 Example Street: paymentReferenceCode / ", await Missing());
        await Put($"/api/buildings/{building}", """{"notApplicable":"streetAddress"}""", HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task CarparkNeedsNoDoorKeys()
    {
        await Put($"/api/properties/{_propertyId}/details", """{"unitType":"Carpark"}""");
        Assert.Equal("Property 1A/10 Example Street: buildingId / ", await Missing());
    }

    [Fact]
    public async Task PeriodicTenancyDoesNotExpire()
    {
        var id = await AddTenancy(_propertyId, "2027-01-20");
        Assert.Equal(1, (await Get("/api/tenancies/expiring")).GetArrayLength());
        await Put($"/api/tenancies/{id}", """{"isPeriodic":true}""");
        Assert.Equal(0, (await Get("/api/tenancies/expiring")).GetArrayLength());
    }
}
