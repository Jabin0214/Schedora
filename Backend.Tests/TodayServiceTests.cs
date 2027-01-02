using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using InspectionApi.Services.PropertyHub;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

public class TodayServiceTests
{
    // 2 Jan 2027, 11:30 in Auckland, still 1 Jan in UTC.
    private sealed class Clock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => DateTimeOffset.Parse("2027-01-01T22:30:00Z");
    }

    private sealed class Failing : IMissingInfoService
    {
        public Task<IReadOnlyList<MissingInfoDto>> GetAsync(CancellationToken cancellationToken = default) =>
            throw new InvalidOperationException("Broken");
    }

    private readonly AppDbContext _db = new(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private TodayService Service(IMissingInfoService? missing = null)
    {
        var clock = new Clock();
        return new(new InspectionTaskService(_db, NullLogger<InspectionTaskService>.Instance, null!, clock), new DueInspectionService(_db, clock),
            new TenancyService(_db, clock), missing ?? new MissingInfoService(_db), NullLogger<TodayService>.Instance);
    }

    private InspectionTask Visit(string? at, Property property) => new()
    {
        Property = property, Type = InspectionType.Other, ScheduledAt = at == null ? null : DateTimeOffset.Parse(at), Notes = at,
    };

    [Fact]
    public async Task ShowsWhatNeedsAttentionToday()
    {
        var property = new Property { Address = "1A/10 Example Street", IsActive = true };
        var former = new Property { Address = "9 Former Road", IsActive = false };
        _db.AddRange(
            Visit("2027-01-02T10:59:00Z", property), Visit("2027-01-02T11:00:00Z", property), Visit("2026-12-20T01:00:00Z", property),
            Visit(null, property), Visit("2027-01-01T23:00:00Z", former),
            new InspectionRecord { Property = property, Type = InspectionType.Routine, ExecutionDate = DateTimeOffset.Parse("2026-06-01T00:00:00Z") },
            new Tenancy { Property = property, Status = TenancyStatus.Active, EndDate = new(2027, 2, 6) },
            new Tenancy { Property = property, Status = TenancyStatus.Active, EndDate = new(2027, 2, 7) },
            new Tenancy { Property = property, SubUnit = "Unit 1", Status = TenancyStatus.Renewed, EndDate = new(2027, 1, 1) });
        await _db.SaveChangesAsync();

        var today = await Service().GetAsync();
        // The last one is 23:59 in Auckland; the next minute is another day.
        Assert.Equal(new[] { "2026-12-20T01:00:00Z", "2027-01-02T10:59:00Z" }, today.Inspections!.Select(t => t.Notes));
        Assert.Equal(1, today.DueInspections);
        Assert.Equal(new DateOnly(2027, 2, 6), Assert.Single(today.EndingTenancies!).EndDate);
        Assert.Equal("Unit 1", Assert.Single(today.UnrecordedRenewals!).SubUnit);
        Assert.Equal(3, today.MissingInfo);
    }

    [Fact]
    public async Task OneFailingPartLeavesTheOthers()
    {
        var today = await Service(new Failing()).GetAsync();
        Assert.Null(today.MissingInfo);
        Assert.Empty(today.Inspections!);
        Assert.Equal(0, today.DueInspections);
        Assert.Empty(today.UnrecordedRenewals!);
    }
}
