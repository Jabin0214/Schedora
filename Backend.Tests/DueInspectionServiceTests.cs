using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Services;
using Microsoft.EntityFrameworkCore;

namespace Backend.Tests;

public class DueInspectionServiceTests
{
    // 24 Dec 2026, 08:00 in Auckland, still 23 Dec in UTC.
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-12-23T19:00:00Z");

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static AppDbContext Db() => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static async Task<Property> AddProperty(AppDbContext db, string address,
        BillingPolicy policy = BillingPolicy.ThreeMonthToggle, bool isActive = true)
    {
        var property = new Property { Address = address, BillingPolicy = policy, IsActive = isActive };
        db.Properties.Add(property);
        await db.SaveChangesAsync();
        return property;
    }

    private static void AddRecord(AppDbContext db, Property property, string date,
        InspectionType type = InspectionType.Routine) =>
        db.InspectionRecords.Add(new InspectionRecord
        {
            PropertyId = property.Id,
            ExecutionDate = DateTimeOffset.Parse(date),
            Type = type
        });

    [Fact]
    public async Task ListsOverdueThenDueSoonThenNeverInspected()
    {
        await using var db = Db();
        await AddProperty(db, "1 Never Road");
        var soon = await AddProperty(db, "2 Soon Road");
        var overdue = await AddProperty(db, "3 Overdue Road");
        var later = await AddProperty(db, "4 Later Road");
        AddRecord(db, soon, "2026-10-01T10:00:00+13:00");
        AddRecord(db, overdue, "2026-03-01T10:00:00+13:00");
        AddRecord(db, overdue, "2026-09-20T10:00:00+12:00");
        AddRecord(db, later, "2026-12-01T10:00:00+13:00");
        await db.SaveChangesAsync();

        var due = await new DueInspectionService(db, new FixedClock()).GetDueInspectionsAsync(30);

        Assert.Equal(new[] { overdue.Address, soon.Address, "1 Never Road" }, due.Select(d => d.Address));
        Assert.Equal(new int?[] { -4, 8, null }, due.Select(d => d.DaysUntilDue));
        Assert.Equal("2026-12-20", due[0].DueDate);
        Assert.Null(due[2].LastInspectionDate);
    }

    [Fact]
    public async Task SixMonthPropertiesUseTheLongerCycle()
    {
        await using var db = Db();
        var property = await AddProperty(db, "1 Six Road", BillingPolicy.SixMonthFree);
        AddRecord(db, property, "2026-09-01T10:00:00+12:00");
        await db.SaveChangesAsync();
        var service = new DueInspectionService(db, new FixedClock());

        Assert.Empty(await service.GetDueInspectionsAsync(30));
        var item = Assert.Single(await service.GetDueInspectionsAsync(90));
        Assert.Equal(6, item.CycleMonths);
        Assert.Equal("2027-03-01", item.DueDate);
    }

    [Fact]
    public async Task DatesAreCountedInNewZealandTime()
    {
        await using var db = Db();
        var property = await AddProperty(db, "1 Morning Road");
        // 24 Sep at 08:00 in Auckland, 23 Sep in UTC: due on 24 Dec, which is today in Auckland.
        AddRecord(db, property, "2026-09-23T20:00:00Z");
        await db.SaveChangesAsync();

        var item = Assert.Single(await new DueInspectionService(db, new FixedClock()).GetDueInspectionsAsync(0));
        Assert.Equal("2026-09-24", item.LastInspectionDate);
        Assert.Equal(0, item.DaysUntilDue);
    }

    [Fact]
    public async Task LeavesOutPropertiesThatAreInactiveOrAlreadyPlanned()
    {
        await using var db = Db();
        await AddProperty(db, "1 Inactive Road", isActive: false);
        var routine = await AddProperty(db, "2 Routine Road");
        var moveIn = await AddProperty(db, "3 Move In Road");
        var moveOut = await AddProperty(db, "4 Move Out Road");
        db.InspectionTasks.AddRange(
            new InspectionTask { PropertyId = routine.Id, Type = InspectionType.Routine },
            new InspectionTask { PropertyId = moveIn.Id, Type = InspectionType.MoveIn },
            new InspectionTask { PropertyId = moveOut.Id, Type = InspectionType.MoveOut });
        await db.SaveChangesAsync();

        var item = Assert.Single(await new DueInspectionService(db, new FixedClock()).GetDueInspectionsAsync(30));
        Assert.Equal(moveOut.Address, item.Address);
    }

    [Fact]
    public async Task MoveInStartsTheCycleAndLaterMoveOutIsReported()
    {
        await using var db = Db();
        var vacated = await AddProperty(db, "1 Vacated Road");
        var relet = await AddProperty(db, "2 Relet Road");
        AddRecord(db, vacated, "2026-08-01T10:00:00+12:00");
        AddRecord(db, vacated, "2026-10-01T10:00:00+13:00", InspectionType.MoveOut);
        AddRecord(db, relet, "2026-09-01T10:00:00+12:00", InspectionType.MoveOut);
        AddRecord(db, relet, "2026-09-05T10:00:00+12:00", InspectionType.MoveIn);
        await db.SaveChangesAsync();

        var due = await new DueInspectionService(db, new FixedClock()).GetDueInspectionsAsync(30);

        Assert.Equal("2026-10-01", due.Single(d => d.PropertyId == vacated.Id).MovedOutDate);
        var reletItem = due.Single(d => d.PropertyId == relet.Id);
        Assert.Equal("2026-12-05", reletItem.DueDate);
        Assert.Null(reletItem.MovedOutDate);
    }
}
