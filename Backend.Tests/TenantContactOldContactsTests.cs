using System.Text;
using InspectionApi.Controllers;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

public class TenantContactOldContactsTests
{
    private const string Header = "Property Address Full,Tenant Group Phone 1,Tenant Group Email\n";
    // 1 is empty, 2 has a new tenant next to an empty row, 3 is not in the file.
    private const string Csv = Header + "1 Empty Road,,\n2 Full Road,,\n2 Full Road,022,new@example.com\n";

    [Fact]
    public async Task PreviewListsOldContactsAndRemovesNothing()
    {
        await using var context = await CreateContextAsync();

        var result = Value(await Controller(context).PreviewTenantContacts(File(Csv)));

        Assert.Equal(new[] { 11, 12 }, result.OldContacts.Select(c => c.Id));
        Assert.Equal("1 Empty Road", result.OldContacts[0].PropertyAddress);
        Assert.Equal(4, await context.TenantContacts.CountAsync());
    }

    [Fact]
    public async Task ImportKeepsOldContactsUnlessTheyAreTicked()
    {
        await using var context = await CreateContextAsync();

        var result = Value(await Controller(context).ImportTenantContacts(File(Csv)));

        Assert.Equal(0, result.RemovedOldContacts);
        Assert.Equal(new[] { 11, 12 }, await IdsAsync(context, 1));
    }

    [Fact]
    public async Task ImportRemovesOnlyTickedContactsThatTheFileCallsOld()
    {
        await using var context = await CreateContextAsync();

        // 31 belongs to a property that the file does not mention.
        var result = Value(await Controller(context).ImportTenantContacts(File(Csv), [11, 31]));

        Assert.Equal(1, result.RemovedOldContacts);
        Assert.Equal(new[] { 12 }, await IdsAsync(context, 1));
        Assert.Equal(new[] { 31 }, await IdsAsync(context, 3));
        Assert.Equal("022", (await context.TenantContacts.SingleAsync(c => c.PropertyId == 2)).Phone);
    }

    [Fact]
    public async Task AFileWithoutBothContactColumnsMarksNothingAsOld()
    {
        await using var context = await CreateContextAsync();

        var result = Value(await Controller(context).PreviewTenantContacts(
            File("Property Address Full,Tenant Group Phone 1\n1 Empty Road,\n")));

        Assert.Empty(result.OldContacts);
    }

    [Fact]
    public async Task ImportKeepsFormerTenantsAndNeverCallsThemOld()
    {
        await using var context = await CreateContextAsync();
        await context.TenantContacts.Where(c => c.Id == 11 || c.Id == 21).ForEachAsync(c => c.IsFormer = true);
        await context.SaveChangesAsync();

        var preview = Value(await Controller(context).PreviewTenantContacts(File(Csv)));
        Assert.Equal(new[] { 12 }, preview.OldContacts.Select(c => c.Id));
        Assert.Equal(0, preview.ExistingRowsToReplace);

        await Controller(context).ImportTenantContacts(File(Csv), [11, 12]);

        Assert.Equal(new[] { 11 }, await IdsAsync(context, 1));
        var kept = await context.TenantContacts.Where(c => c.PropertyId == 2).OrderBy(c => c.IsFormer).ToListAsync();
        Assert.Equal(new[] { "022", "020" }, kept.Select(c => c.Phone));
        Assert.True(kept[1].IsFormer);
    }

    [Fact]
    public void PropertySummarySkipsFormerTenants()
    {
        Assert.Equal("022", InspectionApi.Services.TenantContactSummaryFormatter.Summarize(
        [
            new TenantContact { Id = 1, Phone = "021", IsFormer = true },
            new TenantContact { Id = 2, Phone = "022" },
        ], []).Text);
    }

    private static TenantContactsController Controller(AppDbContext context) =>
        new(context, NullLogger<TenantContactsController>.Instance);

    private static TenantContactImportResponseDto Value(ActionResult<TenantContactImportResponseDto> result) =>
        Assert.IsType<TenantContactImportResponseDto>(Assert.IsType<OkObjectResult>(result.Result).Value);

    private static Task<int[]> IdsAsync(AppDbContext context, int propertyId) =>
        context.TenantContacts.Where(c => c.PropertyId == propertyId).Select(c => c.Id).OrderBy(id => id).ToArrayAsync();

    private static FormFile File(string csv)
    {
        var bytes = Encoding.UTF8.GetBytes(csv);
        return new FormFile(new MemoryStream(bytes), 0, bytes.Length, "file", "contacts.csv");
    }

    private static async Task<AppDbContext> CreateContextAsync()
    {
        var context = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
        context.Properties.AddRange(
            new Property { Id = 1, Address = "1 Empty Road" },
            new Property { Id = 2, Address = "2 Full Road" },
            new Property { Id = 3, Address = "3 Other Road" });
        context.TenantContacts.AddRange(
            new TenantContact { Id = 11, PropertyId = 1, SourceAddress = "1 Empty Road", Phone = "021" },
            new TenantContact { Id = 12, PropertyId = 1, SourceAddress = "1 Empty Road", Email = "old@example.com" },
            new TenantContact { Id = 21, PropertyId = 2, SourceAddress = "2 Full Road", Phone = "020" },
            new TenantContact { Id = 31, PropertyId = 3, SourceAddress = "3 Other Road", Phone = "029" });
        await context.SaveChangesAsync();
        return context;
    }
}
