using System.Text.Json;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace Backend.Tests;

public class PropertyHubModelTests
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    private static AppDbContext NpgsqlContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql("Host=unused").Options);

    [Theory]
    [InlineData(typeof(Building))]
    [InlineData(typeof(PropertyDetails))]
    [InlineData(typeof(Tenancy))]
    [InlineData(typeof(InspectionApi.Models.Record))]
    [InlineData(typeof(Document))]
    public void StartupSqlCreatesEveryColumnOfTheModel(Type type)
    {
        using var db = NpgsqlContext();
        var entity = db.Model.FindEntityType(type)!;
        var sql = PropertyHubStartupSql.Sql;
        var start = sql.IndexOf($"CREATE TABLE IF NOT EXISTS \"{entity.GetTableName()}\" (", StringComparison.Ordinal);
        Assert.True(start >= 0);
        var lines = sql[start..sql.IndexOf(");", start, StringComparison.Ordinal)]
            .Split('\n').Select(line => line.Trim()).ToList();

        foreach (var property in entity.GetProperties())
        {
            var line = Assert.Single(lines, l => l.StartsWith($"\"{property.GetColumnName()}\" ", StringComparison.Ordinal));
            Assert.Contains($" {property.GetColumnType()} ", line);
            Assert.Equal(property.IsNullable, !line.Contains("NOT NULL") && !line.Contains("IDENTITY"));
        }
        foreach (var index in entity.GetIndexes())
            Assert.Contains($"{(index.IsUnique ? "UNIQUE INDEX" : "INDEX")} IF NOT EXISTS \"{index.GetDatabaseName()}\"", sql);
        foreach (var key in entity.GetForeignKeys())
            Assert.Contains($"\"{key.GetConstraintName()}\"", sql);
    }

    [Fact]
    public void StartupSqlOnlyAdds()
    {
        Assert.DoesNotContain("DROP ", PropertyHubStartupSql.Sql);
        Assert.DoesNotContain("UPDATE ", PropertyHubStartupSql.Sql);
        Assert.DoesNotContain("DELETE FROM", PropertyHubStartupSql.Sql);
    }

    [Fact]
    public void IdentitySequenceSyncIncludesNewTables()
    {
        Assert.Contains("\"Buildings\"", DatabaseStartupSql.IdentitySequenceSyncSql);
        Assert.Contains("\"Tenancies\"", DatabaseStartupSql.IdentitySequenceSyncSql);
    }

    [Fact]
    public async Task BuildingAddressKeyIsNormalizedAndSurvivesSaving()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using (var db = new AppDbContext(options))
        {
            db.Buildings.Add(new Building { StreetAddress = " 10 Example St, " });
            await db.SaveChangesAsync();
        }
        await using (var db = new AppDbContext(options))
        {
            var building = await db.Buildings.SingleAsync(b => b.StreetAddressKey == "10 example street");
            Assert.Equal(" 10 Example St, ", building.StreetAddress);
            building.StreetAddress = "12 Example Road";
            Assert.Equal("12 example road", building.StreetAddressKey);
        }
    }

    [Fact]
    public void InputTellsLeftOutFromNull()
    {
        var input = JsonSerializer.Deserialize<TenancyInputDto>(
            """{"notes":null,"endDate":"2027-04-04","weeklyRent":500.50,"status":"Active"}""", Web)!;

        Assert.False(input.TenantNames.HasValue);
        Assert.Equal("Tenant A", input.TenantNames.Or("Tenant A"));
        Assert.True(input.Notes.HasValue);
        Assert.Null(input.Notes.Or("old note"));
        Assert.Equal(new DateOnly(2027, 4, 4), input.EndDate.Value);
        Assert.Equal(500.50m, input.WeeklyRent.Value);
        Assert.Equal(TenancyStatus.Active, input.Status.Value);
        Assert.False(input.RenewalStatus.HasValue);
    }

    [Theory]
    [InlineData("""{"status":null}""", "$.status")]
    [InlineData("""{"status":1}""", "$.status")]
    [InlineData("""{"status":"Unknown"}""", "$.status")]
    [InlineData("""{"endDate":"04/04/2027"}""", "$.endDate")]
    public void InputRejectsInvalidValuesAndNamesTheField(string json, string path) =>
        Assert.Equal(path, Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<TenancyInputDto>(json, Web)).Path);

    [Fact]
    public void OutputUsesEnumNamesAndPlainDates()
    {
        var json = JsonSerializer.Serialize(new TenancyDto
        {
            EndDate = new DateOnly(2027, 4, 4),
            Status = TenancyStatus.Active,
            RenewalStatus = RenewalStatus.NotAsked,
        }, Web);

        Assert.Contains("\"endDate\":\"2027-04-04\"", json);
        Assert.Contains("\"status\":\"Active\"", json);
        Assert.Contains("\"renewalStatus\":\"NotAsked\"", json);
    }
}
