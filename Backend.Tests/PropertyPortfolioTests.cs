using InspectionApi.Controllers;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

public class PropertyPortfolioTests
{
    private static AppDbContext Db() => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
    private static PropertiesController Controller(AppDbContext db) => new(db, NullLogger<PropertiesController>.Instance);

    [Fact]
    public async Task SecondActivePropertyAtTheSameAddressIsRejected()
    {
        await using var db = Db();
        var active = new Property { Address = "8/12 Queen Street" };
        var archived = new Property { Address = "8/12 Queen St", IsActive = false };
        db.Properties.AddRange(active, archived);
        await db.SaveChangesAsync();
        var controller = Controller(db);

        Assert.IsType<BadRequestObjectResult>((await controller.PostProperty(
            new PropertyCreateDto { Address = "8/12 queen st", BillingPolicy = "ThreeMonthToggle" })).Result);
        Assert.IsType<BadRequestObjectResult>(await controller.PutProperty(archived.Id,
            new PropertyUpdateDto { Address = archived.Address, BillingPolicy = "ThreeMonthToggle", IsActive = true }));
        Assert.IsType<NoContentResult>(await controller.PutProperty(active.Id,
            new PropertyUpdateDto { Address = "8/12 Queen Street", BillingPolicy = "ThreeMonthToggle", PropertyCondition = "Good" }));
        Assert.Equal(2, await db.Properties.CountAsync());
    }

    [Fact]
    public async Task ExistingActiveDuplicateCanStillBeEdited()
    {
        await using var db = Db();
        var first = new Property { Address = "8/12 Queen Street" };
        db.Properties.AddRange(first, new Property { Address = "8/12 Queen St" });
        await db.SaveChangesAsync();

        Assert.IsType<NoContentResult>(await Controller(db).PutProperty(first.Id,
            new PropertyUpdateDto { Address = first.Address, BillingPolicy = "ThreeMonthToggle", IsActive = false }));
    }

    [Fact]
    public async Task ActiveListExcludesArchivedButDetailsAndHistoryRemain()
    {
        await using var db = Db();
        var archived = new Property { Address = "10 Old Road", OwnerName = "Owner One", IsActive = false };
        db.Properties.AddRange(archived, new Property { Address = "20 New Road" });
        await db.SaveChangesAsync();
        db.InspectionRecords.Add(new InspectionRecord { PropertyId = archived.Id });
        await db.SaveChangesAsync();
        var controller = Controller(db);
        var active = Assert.IsType<OkObjectResult>((await controller.GetProperties()).Result);
        Assert.Single(Assert.IsAssignableFrom<IEnumerable<PropertyDto>>(active.Value));
        var all = Assert.IsType<OkObjectResult>((await controller.GetProperties(true)).Result);
        Assert.Equal(2, Assert.IsAssignableFrom<IEnumerable<PropertyDto>>(all.Value).Count());
        var detail = Assert.IsType<OkObjectResult>((await controller.GetProperty(archived.Id)).Result);
        Assert.Equal("Owner One", Assert.IsType<PropertyDto>(detail.Value).OwnerName);
        Assert.False(Assert.IsType<PropertyDto>(detail.Value).IsActive);
        Assert.Single(db.InspectionRecords);
    }

    [Fact]
    public async Task NewPropertyInheritsOwnerPolicyAndCanonicalName()
    {
        await using var db = Db();
        db.Properties.Add(new Property { Address = "10 Test Road", OwnerName = "Owner One", BillingPolicy = BillingPolicy.SixMonthFree });
        await db.SaveChangesAsync();
        await Controller(db).PostProperty(new PropertyCreateDto { Address = " 20 Test Road ", OwnerName = " owner   ONE ", BillingPolicy = "ThreeMonthToggle" });
        var added = await db.Properties.SingleAsync(p => p.Address == "20 Test Road");
        Assert.Equal(BillingPolicy.SixMonthFree, added.BillingPolicy);
        Assert.Equal("Owner One", added.OwnerName);
        Assert.True(added.IsActive);
    }

    [Fact]
    public async Task PolicyEditUpdatesSameOwnerOnlyAndPreservesRecordedCharges()
    {
        await using var db = Db();
        var first = new Property { Address = "10 Test Road", OwnerName = "Owner One" };
        var second = new Property { Address = "20 Test Road", OwnerName = "Owner One" };
        var unrelated = new Property { Address = "30 Test Road", OwnerName = "Owner Two" };
        db.Properties.AddRange(first, second, unrelated);
        await db.SaveChangesAsync();
        db.InspectionRecords.Add(new InspectionRecord { PropertyId = first.Id, IsCharged = true });
        await db.SaveChangesAsync();
        await Controller(db).PutProperty(first.Id, new PropertyUpdateDto { Address = first.Address, OwnerName = "Owner One", BillingPolicy = "SixMonthFree" });
        Assert.Equal(BillingPolicy.SixMonthFree, second.BillingPolicy);
        Assert.Equal(BillingPolicy.ThreeMonthToggle, unrelated.BillingPolicy);
        Assert.True((await db.InspectionRecords.SingleAsync()).IsCharged);
    }

    [Fact]
    public async Task OwnerTransferInheritsDestinationPolicyAndLegacyEditKeepsMetadata()
    {
        await using var db = Db();
        var old = new Property { Address = "10 Test Road", OwnerName = "Old Owner", IsActive = false };
        db.Properties.AddRange(old, new Property { Address = "20 Test Road", OwnerName = "New Owner", BillingPolicy = BillingPolicy.SixMonthFree });
        await db.SaveChangesAsync();
        await Controller(db).PutProperty(old.Id, new PropertyUpdateDto { Address = old.Address, BillingPolicy = "ThreeMonthToggle" });
        Assert.Equal("Old Owner", old.OwnerName);
        Assert.False(old.IsActive);
        await Controller(db).PutProperty(old.Id, new PropertyUpdateDto { Address = old.Address, OwnerName = "New Owner", IsActive = true, BillingPolicy = "ThreeMonthToggle" });
        Assert.Equal(BillingPolicy.SixMonthFree, old.BillingPolicy);
        Assert.True(old.IsActive);
    }

    [Fact]
    public async Task TransferToNewOwnerDefaultsToThreeMonths()
    {
        await using var db = Db();
        var property = new Property { Address = "10 Test Road", OwnerName = "Old Owner", BillingPolicy = BillingPolicy.SixMonthFree };
        db.Properties.Add(property);
        await db.SaveChangesAsync();
        await Controller(db).PutProperty(property.Id, new PropertyUpdateDto { Address = property.Address, OwnerName = "New Owner", BillingPolicy = "SixMonthFree" });
        Assert.Equal(BillingPolicy.ThreeMonthToggle, property.BillingPolicy);
    }

    [Fact]
    public void StartupSqlAddsMetadataWithoutRemovingExistingRows()
    {
        Assert.Contains("ADD COLUMN IF NOT EXISTS \"OwnerName\"", DatabaseStartupSql.PropertiesTableSql);
        Assert.Contains("ADD COLUMN IF NOT EXISTS \"IsActive\" boolean NOT NULL DEFAULT true", DatabaseStartupSql.PropertiesTableSql);
        Assert.DoesNotContain("DELETE", DatabaseStartupSql.PropertiesTableSql);
    }
}
