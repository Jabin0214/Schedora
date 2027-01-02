using System.Text;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using InspectionApi.Services.PropertyHub;
using Microsoft.EntityFrameworkCore;

namespace Backend.Tests;

public class PropertyHubImportTests
{
    private readonly DbContextOptions<AppDbContext> _options =
        new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;

    private AppDbContext Db() => new(_options);

    private async Task<PropertyHubImportResultDto> Run(string json, bool save = true, IEnumerable<PropertyHubImportConflictDto>? take = null)
    {
        await using var db = Db();
        return await new PropertyHubImportService(db).RunAsync(new MemoryStream(Encoding.UTF8.GetBytes(json)), save, take?.Select(c => new PropertyHubImportChoiceDto
        {
            List = c.List, Row = c.Row, Field = c.Field, InFile = c.InFile, UpdatedAt = c.UpdatedAt,
        }));
    }

    private async Task Seed(params object[] entities)
    {
        await using var db = Db();
        db.AddRange(entities);
        await db.SaveChangesAsync();
    }

    private static string Counts(PropertyHubImportCountsDto c) => $"{c.New} new, {c.Filled} filled, {c.Unchanged} unchanged, {c.Skipped} skipped";

    private const string FullFile = """
        {
          "version": 1, "generatedOn": "2027-01-02", "palaceListDate": "2026-12-20", "palaceContactsDate": "2026-12-21",
          "buildings": [{"streetAddress": "10 Example St", "name": "Example Tower", "hotWater": "Gas", "verifiedOn": "2027-01-01"}],
          "propertyDetails": [
            {"propertyAddress": "1a/10 Example Street", "buildingStreetAddress": "10 EXAMPLE STREET", "unitNumber": "1A", "unitType": "Room", "chattels": "Oven\nFridge"},
            {"propertyAddress": "5 Sample Road", "bedrooms": 3}
          ],
          "tenancies": [
            {"propertyAddress": "1A/10 Example Street", "startDate": "2026-04-05", "endDate": "2027-04-04", "tenantNames": "Tenant A", "weeklyRent": 500.5, "status": "Active"},
            {"propertyAddress": "1A/10 Example Street", "startDate": "2027-04-10", "tenantNames": "Tenant B", "status": "Active"},
            {"propertyAddress": "5 Sample Road", "subUnit": "Unit 1", "tenantNames": "Tenant C", "status": "Active"},
            {"propertyAddress": "5 Sample Road", "subUnit": "Unit 2", "tenantNames": "Tenant D", "status": "Active"}
          ]
        }
        """;

    private Task SeedProperties() => Seed(new Property { Address = "1A/10 Example Street" }, new Property { Address = "5 Sample Road" });

    [Fact]
    public async Task PreviewCountsWithoutSaving()
    {
        await SeedProperties();
        var result = await Run(FullFile, save: false);

        Assert.False(result.Saved);
        Assert.Equal(("2027-01-02", "2026-12-20", "2026-12-21"), (result.GeneratedOn, result.PalaceListDate, result.PalaceContactsDate));
        Assert.Equal("1 new, 0 filled, 0 unchanged, 0 skipped", Counts(result.Buildings));
        Assert.Equal("2 new, 0 filled, 0 unchanged, 0 skipped", Counts(result.PropertyDetails));
        Assert.Equal("4 new, 0 filled, 0 unchanged, 0 skipped", Counts(result.Tenancies));
        Assert.Empty(result.Problems);
        await using var db = Db();
        Assert.False(await db.Buildings.AnyAsync() || await db.PropertyDetails.AnyAsync() || await db.Tenancies.AnyAsync());
    }

    [Fact]
    public async Task ImportingTheSameFileTwiceChangesNothing()
    {
        await SeedProperties();
        Assert.True((await Run(FullFile)).Saved);
        await using (var db = Db())
        {
            var details = await db.PropertyDetails.Include(d => d.Building).SingleAsync(d => d.UnitNumber == "1A");
            Assert.Equal("Example Tower", details.Building!.Name);
            Assert.Equal("Oven\nFridge", details.Chattels);
            Assert.Equal(2, await db.Tenancies.CountAsync(t => t.PropertyId == details.PropertyId && t.Status == TenancyStatus.Active));
        }
        var before = await Snapshot();

        var second = await Run(FullFile);
        Assert.Equal("0 new, 0 filled, 1 unchanged, 0 skipped", Counts(second.Buildings));
        Assert.Equal("0 new, 0 filled, 2 unchanged, 0 skipped", Counts(second.PropertyDetails));
        Assert.Equal("0 new, 0 filled, 4 unchanged, 0 skipped", Counts(second.Tenancies));
        Assert.Empty(second.Conflicts);
        Assert.Equal(before, await Snapshot());
    }

    private async Task<string> Snapshot()
    {
        await using var db = Db();
        return System.Text.Json.JsonSerializer.Serialize(new
        {
            Buildings = await db.Buildings.AsNoTracking().OrderBy(b => b.Id).ToListAsync(),
            Details = await db.PropertyDetails.AsNoTracking().OrderBy(d => d.PropertyId).ToListAsync(),
            Tenancies = await db.Tenancies.AsNoTracking().OrderBy(t => t.Id).ToListAsync(),
            Records = await db.Records.AsNoTracking().OrderBy(r => r.Id).ToListAsync(),
            Documents = await db.Documents.AsNoTracking().OrderBy(d => d.Id).ToListAsync(),
        });
    }

    [Fact]
    public async Task OnlyEmptyFieldsAreFilledAndDifferencesAreListed()
    {
        var property = new Property { Address = "1A/10 Example Street" };
        await Seed(
            property,
            new Building { StreetAddress = "10 Example Street", HotWater = "Electric", Notes = "Keep" },
            new PropertyDetails { Property = property, DoorKeys = "3 keys", Building = new Building { StreetAddress = "12 Other Street" } },
            new Tenancy { Property = property, StartDate = new DateOnly(2026, 4, 5), TenantNames = "Tenant A", Status = TenancyStatus.Ended });

        var result = await Run("""
            {"version":1,
             "buildings":[{"streetAddress":"10 Example St","hotWater":"Gas","power":"Own meter","notes":null}],
             "propertyDetails":[{"propertyAddress":"1A/10 Example Street","buildingStreetAddress":"10 Example Street","doorKeys":"2 keys","carpark":"12","unitType":"Carpark"}],
             "tenancies":[{"propertyAddress":"1A/10 Example Street","startDate":"2026-04-05","tenantNames":"Tenant A","status":"Active","bond":2000}]}
            """);

        Assert.Equal(new[] { 1, 1, 1 }, new[] { result.Buildings.Filled, result.PropertyDetails.Filled, result.Tenancies.Filled });
        Assert.Equal(
            new[] { "hotWater: Electric / Gas", "buildingStreetAddress: 12 Other Street / 10 Example Street", "unitType: Room / Carpark", "doorKeys: 3 keys / 2 keys", "status: Ended / Active" }.Order(),
            result.Conflicts.Select(c => $"{c.Field}: {c.Saved} / {c.InFile}").Order());
        await using var db = Db();
        var building = await db.Buildings.SingleAsync(b => b.StreetAddress == "10 Example Street");
        Assert.Equal(("Electric", "Own meter", "Keep"), (building.HotWater, building.Power, building.Notes));
        var details = await db.PropertyDetails.Include(d => d.Building).SingleAsync();
        Assert.Equal(("3 keys", "12", "12 Other Street"), (details.DoorKeys, details.Carpark, details.Building!.StreetAddress));
        var tenancy = await db.Tenancies.SingleAsync();
        Assert.Equal((TenancyStatus.Ended, 2000m), (tenancy.Status, tenancy.Bond!.Value));
    }

    private const string NewerFile = """
        {"version":1,
         "buildings":[{"streetAddress":"10 Example Street","hotWater":"Gas","power":"Own meter","source":"New list","verifiedOn":"2027-01-01"}],
         "propertyDetails":[{"propertyAddress":"1A/10 Example Street","buildingStreetAddress":"10 Example Street","doorKeys":"2 keys","unitType":"Carpark"}],
         "tenancies":[{"propertyAddress":"1A/10 Example Street","startDate":"2026-04-05","endDate":"2027-04-04","weeklyRent":520.50,"status":"Active"}]}
        """;

    private async Task SeedOlderData()
    {
        var property = new Property { Address = "1A/10 Example Street" };
        await Seed(
            property,
            new Building { StreetAddress = "10 Example Street", HotWater = "Electric", Power = "Shared", Notes = "Keep", Source = "Old list", VerifiedOn = new DateOnly(2026, 1, 1) },
            new PropertyDetails { Property = property, DoorKeys = "3 keys", Source = "Office", Building = new Building { StreetAddress = "12 Other Street" } },
            new Tenancy { Property = property, StartDate = new DateOnly(2026, 4, 5), EndDate = new DateOnly(2027, 3, 1), WeeklyRent = 500, Status = TenancyStatus.Active, Notes = "Keep" });
    }

    [Fact]
    public async Task OnlyChosenValuesAreReplacedAndTheirSourceComesAlong()
    {
        await SeedOlderData();
        var preview = (await Run(NewerFile, save: false)).Conflicts;
        var hotWater = preview.Single(c => c.Field == "hotWater");
        Assert.Equal(("Old list", new DateOnly(2026, 1, 1), "New list", new DateOnly(2027, 1, 1)),
            (hotWater.SavedSource, hotWater.SavedVerifiedOn!.Value, hotWater.InFileSource, hotWater.InFileVerifiedOn!.Value));

        string[] chosen = ["hotWater", "buildingStreetAddress", "weeklyRent"];
        var result = await Run(NewerFile, take: preview.Where(c => chosen.Contains(c.Field)));
        Assert.Equal(5, result.Taken);
        Assert.Equal(new[] { "doorKeys", "endDate", "power", "unitType" }, result.Conflicts.Select(c => c.Field).Order());
        Assert.Equal(new[] { 1, 1, 1 }, new[] { result.Buildings.Filled, result.PropertyDetails.Filled, result.Tenancies.Filled });
        Assert.DoesNotContain(result.Conflicts, c => c.ChangedSincePreview);

        await using (var db = Db())
        {
            var building = await db.Buildings.SingleAsync(b => b.StreetAddress == "10 Example Street");
            Assert.Equal(("Gas", "Shared", "Keep", "New list", new DateOnly(2027, 1, 1)), (building.HotWater, building.Power, building.Notes, building.Source, building.VerifiedOn!.Value));
            var details = await db.PropertyDetails.Include(d => d.Building).SingleAsync();
            Assert.Equal(("10 Example Street", "3 keys", "Office"), (details.Building!.StreetAddress, details.DoorKeys, details.Source));
            var tenancy = await db.Tenancies.SingleAsync();
            Assert.Equal((520.50m, new DateOnly(2027, 3, 1), "Keep"), (tenancy.WeeklyRent!.Value, tenancy.EndDate!.Value, tenancy.Notes));
        }

        var before = await Snapshot();
        Assert.Equal(new[] { "doorKeys", "endDate", "power", "unitType" }, (await Run(NewerFile)).Conflicts.Select(c => c.Field).Order());
        Assert.Equal(before, await Snapshot());
    }

    [Fact]
    public async Task ChosenValueIsKeptWhenTheRecordOrTheFileChangedSinceThePreview()
    {
        await SeedOlderData();
        var preview = (await Run(NewerFile, save: false)).Conflicts;
        await using (var db = Db())
        {
            var tenancy = await db.Tenancies.SingleAsync();
            tenancy.WeeklyRent = 510;
            tenancy.UpdatedAt = tenancy.UpdatedAt.AddMinutes(1);
            await db.SaveChangesAsync();
        }

        var result = await Run(NewerFile.Replace("2 keys", "4 keys"), take: preview.Where(c => c.Field is "weeklyRent" or "doorKeys" or "hotWater"));
        Assert.Equal(new[] { "doorKeys", "weeklyRent" }, result.Conflicts.Where(c => c.ChangedSincePreview).Select(c => c.Field).Order());
        await using var saved = Db();
        Assert.Equal(510, (await saved.Tenancies.SingleAsync()).WeeklyRent);
        Assert.Equal("3 keys", (await saved.PropertyDetails.SingleAsync()).DoorKeys);
        Assert.Equal("Gas", (await saved.Buildings.SingleAsync(b => b.StreetAddress == "10 Example Street")).HotWater);
    }

    [Fact]
    public async Task ChosenValuesThatDoNotFitLeaveTheRecordAsItWas()
    {
        await SeedOlderData();
        var file = NewerFile.Replace("2027-04-04", "2026-01-01").Replace("2 keys", new string('x', 301));
        var preview = (await Run(file, save: false)).Conflicts;
        var before = await Snapshot();
        var result = await Run(file, take: preview.Where(c => c.List != "buildings"));
        Assert.Equal(2, result.Problems.Count);
        Assert.Equal(before, await Snapshot());
    }

    [Fact]
    public async Task AddressesHaveToMatchExactlyAndEveryMissIsListed()
    {
        await Seed(
            new Property { Address = "1A/10 Example Street" },
            new Property { Address = "7 Twice Road" }, new Property { Address = "7 Twice Rd" },
            new Property { Address = "8 Moved Road", IsActive = false }, new Property { Address = "8 Moved Road" });

        var result = await Run("""
            {"version":1,
             "propertyDetails":[
               {"propertyAddress":"1B/10 Example Street","bedrooms":1},
               {"propertyAddress":"7 Twice Road","bedrooms":1},
               {"propertyAddress":"8 Moved Road","bedrooms":1},
               {"propertyAddress":"1A/10 Example Street","buildingStreetAddress":"99 Nowhere Street","bedrooms":2},
               {"bedrooms":4}, "text"],
             "tenancies":[{"propertyAddress":"1A/10 Example Streets"}]}
            """);

        Assert.Equal(
            new[] { "propertyDetails 1 True", "propertyDetails 2 True", "propertyDetails 4 False", "propertyDetails 5 True", "propertyDetails 6 True", "tenancies 1 True" },
            result.Problems.Select(p => $"{p.List} {p.Row} {p.RowSkipped}"));
        Assert.Equal("2 new, 0 filled, 0 unchanged, 4 skipped", Counts(result.PropertyDetails));
        await using var db = Db();
        Assert.True(await db.PropertyDetails.AnyAsync(d => d.Property!.Address == "8 Moved Road" && d.Property.IsActive));
        Assert.Empty(db.Tenancies);
    }

    [Fact]
    public async Task InvalidRowsAreListedAndTheOthersImported()
    {
        await SeedProperties();
        var result = await Run("""
            {"version":1,
             "buildings":[
               {"streetAddress":"10 Example Street","postcode":"12345678901"},
               {"streetAddress":"12 Example Street","colour":"red","buildingId":4},
               {"streetAddress":"14 Example St"},{"streetAddress":"14 Example Street","name":"Other"}],
             "tenancies":[
               {"propertyAddress":"5 Sample Road","startDate":"2026-02-30"},
               {"propertyAddress":"5 Sample Road","startDate":"2026-03-01","status":"Finished"},
               {"propertyAddress":"5 Sample Road","startDate":"2026-04-01","endDate":"2026-03-01"},
               {"propertyAddress":"5 Sample Road","startDate":"2026-05-01"}]}
            """);

        Assert.Equal("1 new, 0 filled, 0 unchanged, 3 skipped", Counts(result.Buildings));
        Assert.Equal("1 new, 0 filled, 0 unchanged, 3 skipped", Counts(result.Tenancies));
        Assert.Contains(result.Problems, p => p.List == "tenancies" && p.Row == 1 && p.Reason.Contains("startDate"));
        Assert.Contains(result.Problems, p => p.List == "tenancies" && p.Row == 2 && p.Reason.Contains("status"));
        Assert.Equal(2, result.Problems.Count(p => p.Row == 2 && p.List == "buildings" && !p.RowSkipped));
        Assert.Equal(2, result.Problems.Count(p => p.Reason.Contains("rows 3, 4")));
        await using var db = Db();
        Assert.Equal("12 Example Street", (await db.Buildings.SingleAsync()).StreetAddress);
    }

    [Fact]
    public async Task RejectedFillLeavesTheSavedRecordAsItWas()
    {
        await Seed(new Tenancy { Property = new Property { Address = "5 Sample Road" }, StartDate = new DateOnly(2026, 4, 5), TenantNames = "Tenant A" });
        var before = await Snapshot();
        var result = await Run("""{"version":1,"tenancies":[{"propertyAddress":"5 Sample Road","startDate":"2026-04-05","endDate":"2026-04-01","notes":"x"}]}""");
        Assert.Single(result.Problems);
        Assert.Equal(1, result.Tenancies.Skipped);
        Assert.Equal(before, await Snapshot());
    }

    [Theory]
    // Saved start dates, then whether a tenancy without a start date is taken as the same one, added, or left for checking.
    [InlineData("", "new")]
    [InlineData("none", "filled")]
    [InlineData("none,2026-01-01", "filled")]
    [InlineData("2026-01-01", "skipped")]
    [InlineData("none,none", "skipped")]
    public async Task TenancyWithoutStartDateIsNeverGuessed(string saved, string expected)
    {
        var property = new Property { Address = "5 Sample Road" };
        await Seed([property, .. saved.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(day => new Tenancy
        {
            Property = property, SubUnit = "Unit 1", StartDate = day == "none" ? null : DateOnly.Parse(day),
        })]);

        var counts = (await Run("""{"version":1,"tenancies":[{"propertyAddress":"5 Sample Road","subUnit":"Unit 1","notes":"x"}]}""")).Tenancies;
        Assert.Equal(expected, counts.New == 1 ? "new" : counts.Filled == 1 ? "filled" : counts.Skipped == 1 ? "skipped" : "unchanged");
    }

    [Fact]
    public async Task PeriodicAndNotApplicableAreFilledAndExported()
    {
        await SeedProperties();
        await Run(FullFile);
        var more = """
            {"version":1,
             "buildings":[{"streetAddress":"10 Example St","notApplicable":"power"}],
             "tenancies":[{"propertyAddress":"5 Sample Road","subUnit":"Unit 1","isPeriodic":true,"notApplicable":"bond"},
                          {"propertyAddress":"5 Sample Road","subUnit":"Unit 2","notApplicable":"birthday"}]}
            """;
        var result = await Run(more);
        Assert.Equal((1, 1, 1), (result.Buildings.Filled, result.Tenancies.Filled, result.Tenancies.Skipped));
        Assert.Empty(result.Conflicts);
        var file = await Export();
        Assert.Contains("\"isPeriodic\": true", file);
        Assert.Contains("\"notApplicable\": \"power\"", file);
        Assert.Equal(1, (await Run(more)).Tenancies.Unchanged);
    }

    private const string RecordsFile = """
        {"version":1,"records":[
          {"sourceKey":"a","category":"Rules","title":"Office","body":"# One\n\n两行 <b>x</b>","source":"Handbook"},
          {"sourceKey":"b","buildingStreetAddress":"10 Example St","category":"Access","title":"Tower","body":"Fob","verifiedOn":"2027-01-01"},
          {"sourceKey":"c","propertyAddress":"1A/10 Example Street","category":"Condition","title":"Room","body":"Old carpet"},
          {"sourceKey":"d","propertyAddress":"1A/10 Example Street","tenancyStartDate":"2026-04-05","title":"Lease","body":"Pays monthly"},
          {"sourceKey":"e","propertyAddress":"5 Sample Road","tenancySubUnit":"unit 1","tenancyStartDate":"none","title":"No date","body":"x"},
          {"sourceKey":"f","propertyAddress":"5 Sample Road","title":"House","body":"y"}
        ]}
        """;

    [Fact]
    public async Task RecordsAreImportedOnceAndDifferencesAreOnlyTakenWhenChosen()
    {
        await SeedProperties();
        await Run(FullFile);
        await Run(RecordsFile);
        await using (var db = Db())
        {
            Assert.Equal("10 Example St", (await db.Records.Include(r => r.Building).SingleAsync(r => r.SourceKey == "b")).Building!.StreetAddress);
            Assert.Equal("Tenant A", (await db.Records.Include(r => r.Tenancy).SingleAsync(r => r.SourceKey == "d")).Tenancy!.TenantNames);
            Assert.Equal("Tenant C", (await db.Records.Include(r => r.Tenancy).SingleAsync(r => r.SourceKey == "e")).Tenancy!.TenantNames);
        }
        var before = await Snapshot();
        Assert.Equal("0 new, 0 filled, 6 unchanged, 0 skipped", Counts((await Run(RecordsFile)).Records));
        Assert.Equal(before, await Snapshot());

        var newer = RecordsFile.Replace("Old carpet", "New carpet").Replace("\"propertyAddress\":\"5 Sample Road\",\"title\":\"House\"", "\"buildingStreetAddress\":\"10 Example St\",\"title\":\"House\"");
        var preview = await Run(newer, save: false);
        Assert.Equal(new[] { "belongsTo: 5 Sample Road / 10 Example St", "body: Old carpet / New carpet" },
            preview.Conflicts.Select(c => $"{c.Field}: {c.Saved} / {c.InFile}").Order());
        await Run(newer);
        Assert.Equal(before, await Snapshot());

        Assert.Equal(2, (await Run(newer, take: preview.Conflicts)).Taken);
        await using (var db = Db())
        {
            Assert.Equal("New carpet", (await db.Records.SingleAsync(r => r.SourceKey == "c")).Body);
            var moved = await db.Records.Include(r => r.Building).SingleAsync(r => r.SourceKey == "f");
            Assert.Equal(("10 Example St", null), (moved.Building!.StreetAddress, moved.PropertyId));
        }
        Assert.Empty((await Run(newer)).Conflicts);
    }

    [Theory]
    [InlineData("")]
    [InlineData(""","sourceKey":"k","buildingStreetAddress":"99 Nowhere Street" """)]
    [InlineData(""","sourceKey":"k","buildingStreetAddress":12 """)]
    [InlineData(""","sourceKey":"k","propertyAddress":"99 Nowhere Street" """)]
    [InlineData(""","sourceKey":"k","propertyAddress":"5 Sample Road","buildingStreetAddress":"10 Example Street" """)]
    [InlineData(""","sourceKey":"k","propertyAddress":"5 Sample Road","tenancyStartDate":"2020-01-01" """)]
    [InlineData(""","sourceKey":"k","propertyAddress":"5 Sample Road","tenancySubUnit":"Unit 1" """)]
    [InlineData(""","sourceKey":"k","tenancyStartDate":"none" """)]
    [InlineData(""","sourceKey":"k","category":"Birthdays" """)]
    public async Task RecordWithoutAClearPlaceIsSkippedAndListed(string rest)
    {
        await SeedProperties();
        await Run(FullFile);
        var result = await Run($$"""{"version":1,"records":[{"title":"x","body":"y"{{rest}}}]}""");
        Assert.Equal(("0 new, 0 filled, 0 unchanged, 1 skipped", 1), (Counts(result.Records), result.Problems.Count));
        await using var db = Db();
        Assert.False(await db.Records.AnyAsync());
    }

    private const string DocumentsFile = """
        {"version":1,"documents":[
          {"path":"Agreements/5 Sample Road/租约 #2 (new).pdf","propertyAddress":"5 Sample Road","kind":"Tenancy","title":"Agreement","documentDate":"2026-04-01"},
          {"path":"Buildings/Tower rules.pdf","buildingStreetAddress":"10 Example St","kind":"Rules","title":"Rules"},
          {"path":"Bond.pdf","propertyAddress":"1A/10 Example Street","tenancyStartDate":"2026-04-05","title":"Bond"}
        ]}
        """;

    [Fact]
    public async Task DocumentsAreRecognisedByTheirPath()
    {
        await SeedProperties();
        await Run(FullFile);
        await Run(DocumentsFile);
        await using (var db = Db())
        {
            Assert.Equal(new[] { DocumentKind.Tenancy, DocumentKind.Rules, DocumentKind.Other }, await db.Documents.OrderBy(d => d.Id).Select(d => d.Kind).ToListAsync());
            Assert.True(await db.Documents.AnyAsync(d => d.FilePath == "Agreements/5 Sample Road/租约 #2 (new).pdf" && d.PropertyId != null));
        }
        var before = await Snapshot();
        Assert.Equal("0 new, 0 filled, 3 unchanged, 0 skipped", Counts((await Run(DocumentsFile)).Documents));
        Assert.Equal("title: Agreement / Lease", Assert.Single((await Run(DocumentsFile.Replace("\"Agreement\"", "\"Lease\""))).Conflicts.Select(c => $"{c.Field}: {c.Saved} / {c.InFile}")));
        Assert.Equal(before, await Snapshot());
    }

    private async Task Move(string from, string to)
    {
        await using var db = Db();
        var id = await db.Documents.Where(d => d.FilePath == from).Select(d => d.Id).SingleAsync();
        await new DocumentService(db).UpdateAsync(id, new() { FilePath = to });
    }

    [Fact]
    public async Task DocumentIsStillRecognisedByAPathItHadBefore()
    {
        await SeedProperties();
        await Run(FullFile);
        await Run(DocumentsFile);
        await Move("Bond.pdf", "Bonds/Bond.pdf");
        await Move("Bonds/Bond.pdf", "Bonds/2026/Bond.pdf");
        var (file, before) = (await Export(), await Snapshot());

        foreach (var path in new[] { "Bond.pdf", "Bonds/Bond.pdf", "Bonds/2026/Bond.pdf" })
            Assert.Equal("0 new, 0 filled, 3 unchanged, 0 skipped", Counts((await Run(DocumentsFile.Replace("Bond.pdf", path))).Documents));
        Assert.Equal("0 new, 0 filled, 3 unchanged, 0 skipped", Counts((await Run(file)).Documents));
        Assert.Equal(before, await Snapshot());

        // The old and the new path in one file are the same document twice.
        var twice = DocumentsFile.Replace("]}", """,{"path":"Bonds/2026/Bond.pdf","propertyAddress":"5 Sample Road","title":"Bond"}]}""");
        Assert.Equal("0 new, 0 filled, 2 unchanged, 2 skipped", Counts((await Run(twice)).Documents));
        Assert.Equal(before, await Snapshot());

        // An export takes the old paths along.
        var other = new PropertyHubImportTests();
        await other.SeedProperties();
        await other.Run(file);
        Assert.Equal("0 new, 0 filled, 3 unchanged, 0 skipped", Counts((await other.Run(DocumentsFile)).Documents));
        Assert.Equal(file, await other.Export());
    }

    [Fact]
    public async Task PathThatAnotherDocumentHasNowStandsForThatOne()
    {
        await SeedProperties();
        await Run(FullFile);
        await Run(DocumentsFile);
        await Move("Bond.pdf", "Old bond.pdf");
        await Move("Buildings/Tower rules.pdf", "Bond.pdf");
        Assert.Equal("title: Rules / Bond", Assert.Single(
            (await Run("""{"version":1,"documents":[{"path":"Bond.pdf","buildingStreetAddress":"10 Example St","title":"Bond"}]}""")).Conflicts
                .Select(c => $"{c.Field}: {c.Saved} / {c.InFile}")));

        // Both were there once: nothing says which one is meant.
        await Move("Bond.pdf", "Rules.pdf");
        var result = await Run("""{"version":1,"documents":[{"path":"Bond.pdf","propertyAddress":"5 Sample Road","title":"Bond"}]}""");
        Assert.Equal(("0 new, 0 filled, 0 unchanged, 1 skipped", 1), (Counts(result.Documents), result.Problems.Count));
    }

    [Theory]
    [InlineData(""" "path":"a.pdf" """)]
    [InlineData(""" "propertyAddress":"5 Sample Road" """)]
    [InlineData(""" "path":"/Users/x/a.pdf","propertyAddress":"5 Sample Road" """)]
    [InlineData(""" "path":"../a.pdf","propertyAddress":"5 Sample Road" """)]
    [InlineData(""" "path":"C:\\a.pdf","propertyAddress":"5 Sample Road" """)]
    [InlineData(""" "path":"a.pdf","propertyAddress":"5 Sample Road","kind":"Passport" """)]
    [InlineData(""" "path":"a.pdf","propertyAddress":"5 Sample Road","buildingStreetAddress":"10 Example Street" """)]
    public async Task DocumentWithoutAUsablePathOrPlaceIsSkipped(string rest)
    {
        await SeedProperties();
        await Run(FullFile);
        var result = await Run($$"""{"version":1,"documents":[{"title":"x",{{rest}}}]}""");
        Assert.Equal(("0 new, 0 filled, 0 unchanged, 1 skipped", 1), (Counts(result.Documents), result.Problems.Count));
        await using var db = Db();
        Assert.False(await db.Documents.AnyAsync());
    }

    private async Task<string> Export()
    {
        await using var db = Db();
        return Encoding.UTF8.GetString((await new PropertyHubExportService(db).RunAsync()).Content);
    }

    [Fact]
    public async Task ExportGivesTheSameDataInAnEmptyDatabaseAndChangesNothingInItsOwn()
    {
        await SeedProperties();
        await Run(FullFile);
        Assert.Equal("6 new, 0 filled, 0 unchanged, 0 skipped", Counts((await Run(RecordsFile)).Records));
        Assert.Equal("3 new, 0 filled, 0 unchanged, 0 skipped", Counts((await Run(DocumentsFile)).Documents));
        await using (var db = Db())
        {
            db.Buildings.Add(new Building { StreetAddress = "2 Ānother Street", Notes = "两行\n<b>\"text\"</b> & more" });
            await db.SaveChangesAsync();
        }
        var (file, before) = (await Export(), await Snapshot());
        Assert.Contains("两行", file);
        Assert.Contains("\"weeklyRent\": 500.5", file);

        var own = await Run(file);
        Assert.Equal((0, 0), (own.Problems.Count, own.Conflicts.Count));
        Assert.Equal(before, await Snapshot());
        Assert.Equal(file, await Export());

        var other = new PropertyHubImportTests();
        // In another order, so that nothing depends on the ids.
        await other.Seed(new Property { Address = "5 Sample Road" }, new Property { Address = "1A/10 Example Street" });
        var result = await other.Run(file);
        Assert.Equal((2, 2, 4, 6, 3, 0), (result.Buildings.New, result.PropertyDetails.New, result.Tenancies.New, result.Records.New, result.Documents.New, result.Problems.Count));
        Assert.Equal(file, await other.Export());
    }

    [Fact]
    public async Task ExportNeverNamesAnotherPropertyWithTheSameAddress()
    {
        var old = new Property { Address = "8 Moved Road", IsActive = false };
        var current = new Property { Address = "8 Moved Rd" };
        await Seed(old, current, new PropertyDetails { Property = old, DoorKeys = "Old key" }, new PropertyDetails { Property = current, Bedrooms = 2 },
            new Tenancy { Property = old, TenantNames = "Former Tenant" });
        var (file, before) = (await Export(), await Snapshot());
        Assert.DoesNotContain("Old key", file);
        Assert.DoesNotContain("Former Tenant", file);
        Assert.Equal(2, System.Text.Json.JsonDocument.Parse(file).RootElement.GetProperty("leftOut").GetArrayLength());
        Assert.Empty((await Run(file)).Problems);
        Assert.Equal(before, await Snapshot());
    }

    [Theory]
    [InlineData("not json")]
    [InlineData("[]")]
    [InlineData("""{"buildings":[]}""")]
    [InlineData("""{"version":2}""")]
    [InlineData("""{"version":"1"}""")]
    [InlineData("""{"version":1,"tenancies":{}}""")]
    [InlineData("""{"version":1,"records":{}}""")]
    [InlineData("""{"version":1,"documents":"x"}""")]
    public async Task UnusableFileIsRefused(string json) =>
        await Assert.ThrowsAsync<InvalidDataException>(() => Run(json));

    [Fact]
    public async Task FileWithByteOrderMarkIsRead() => Assert.True((await Run("\uFEFF{\"version\":1}")).Saved);
}
