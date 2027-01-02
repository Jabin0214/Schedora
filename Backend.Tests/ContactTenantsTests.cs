using System.Text;
using InspectionApi.Controllers;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

/// <summary>Whose phone number it is: from the file or from a person, and never a guess.</summary>
public class ContactTenantsTests : IDisposable
{
    private const string Header = "Property Address Full,Tenant Full Name,Tenant Group Phone 1,Tenant Group Email\n";

    private readonly AppDbContext _context = new(new DbContextOptionsBuilder<AppDbContext>()
        .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
    private readonly TenantContactsController _controller;

    public ContactTenantsTests()
    {
        _context.Properties.AddRange(new Property { Id = 1, Address = "1 Test Road" }, new Property { Id = 2, Address = "2 Test Road" });
        AddTenancy(10, "Ann Example & Bob Example", "Room A");
        AddTenancy(11, "Cy Sample", "Room B");
        _context.SaveChanges();
        _controller = new(_context, NullLogger<TenantContactsController>.Instance);
    }

    public void Dispose() => _context.Dispose();

    [Theory]
    [InlineData("Ann Example", 10)]
    [InlineData("  bob   EXAMPLE ", 10)]
    [InlineData("Ann Example & Bob Example", 10)]
    [InlineData("Cy Sample", 11)]
    [InlineData("Cy", null)]
    [InlineData("Cy J Sample", null)]
    [InlineData("Someone Else", null)]
    public async Task AFileRowGetsTheTenancyOnlyForExactlyTheSameName(string name, int? tenancyId)
    {
        await Import($"1 Test Road,{name},021 000 001,\n");

        var contact = await SingleAsync();
        Assert.Equal(name.Trim(), contact.Tenant);
        Assert.Equal(tenancyId, contact.TenancyId);
    }

    [Fact]
    public async Task ANameInTwoTenanciesOrInAnEndedOneIsNotLinked()
    {
        AddTenancy(12, "cy sample", "Room C");
        AddTenancy(13, "Dee Past", status: TenancyStatus.Ended);
        await _context.SaveChangesAsync();

        await Import("1 Test Road,Cy Sample,021 000 001,\n1 Test Road,Dee Past,021 000 002,\n2 Test Road,Ann Example,021 000 003,\n");

        Assert.All(await ListAsync(), c => Assert.Null(c.TenancyId));
    }

    [Fact]
    public async Task TenantsWhoShareANumberAreNamedTogether()
    {
        await Import("1 Test Road,Ann Example,021 000 001,\n1 Test Road,Bob Example,021 000 001,\n2 Test Road,Eve One,021 000 002,\n2 Test Road,eve one,021 000 002,\n");

        var contacts = await ListAsync();
        Assert.Equal(new[] { "Ann Example, Bob Example", "Eve One" }, contacts.Select(c => c.Tenant));
        Assert.Equal(new int?[] { 10, null }, contacts.Select(c => c.TenancyId));
    }

    [Fact]
    public async Task TenantsOfTwoTenanciesWhoShareANumberAreNotLinked()
    {
        await Import("1 Test Road,Ann Example,021 000 001,\n1 Test Road,Cy Sample,021 000 001,\n");

        Assert.Null((await SingleAsync()).TenancyId);
    }

    [Fact]
    public async Task AFileWithoutNamesLeavesTheTenantUnknown()
    {
        var result = Value(await _controller.ImportTenantContacts(File("Property Address Full,Tenant Group Phone 1\n1 Test Road,021 000 001\n")));

        Assert.Equal((1, 0), (result.ImportedRows, result.NamedRows));
        var contact = await SingleAsync();
        Assert.Null(contact.Tenant);
        Assert.Null(contact.TenancyId);
    }

    [Fact]
    public async Task AnImportKeepsWhatAPersonChose()
    {
        await Import("1 Test Road,Ann Example,021 000 001,ann@example.com\n");
        await _controller.UpdateTenant((await SingleAsync()).Id, new() { TenancyId = 11, TenantName = " Cy's office " });

        // The number is written in another way, and the email is new.
        var file = "1 Test Road,Ann Example,+64 21 000001,new@example.com\n";
        Assert.Empty(Value(await _controller.PreviewTenantContacts(File(Header + file))).LostTenants);
        await Import(file);
        await Import(file);

        var contact = await SingleAsync();
        Assert.Equal(("Cy's office", 11), (contact.Tenant, contact.TenancyId));
    }

    [Fact]
    public async Task AnImportDoesNotFillInWhatAPersonCleared()
    {
        await Import("1 Test Road,Ann Example,021 000 001,\n");
        await _controller.UpdateTenant((await SingleAsync()).Id, new());

        await Import("1 Test Road,Ann Example,021 000 001,\n");

        Assert.Null((await SingleAsync()).Tenant);
    }

    [Fact]
    public async Task ThePreviewListsChoicesThatNoRowTakesOver()
    {
        await Import("1 Test Road,Ann Example,021 000 001,\n");
        await _controller.UpdateTenant((await SingleAsync()).Id, new() { TenantName = "Chosen" });

        var preview = Value(await _controller.PreviewTenantContacts(File(Header + "1 Test Road,Bob Example,021 000 009,\n")));

        Assert.Equal("Chosen", Assert.Single(preview.LostTenants).Tenant);
        Assert.Equal("Chosen", (await SingleAsync()).Tenant);
        await Import("1 Test Road,Bob Example,021 000 009,\n");
        Assert.Equal("Bob Example", (await SingleAsync()).Tenant);
    }

    [Fact]
    public async Task DifferentChoicesForOneNumberAreNotCarriedOver()
    {
        foreach (var (email, name) in new[] { ("a@example.com", "First"), ("b@example.com", "Second") })
            _context.TenantContacts.Add(new TenantContact
            {
                PropertyId = 1, SourceAddress = "1 Test Road", Phone = "021 000 001", Email = email, TenantName = name, IsTenantChosen = true,
            });
        await _context.SaveChangesAsync();

        // The same row as before is clear; one that only shares the number is not.
        var preview = Value(await _controller.PreviewTenantContacts(File(Header + "1 Test Road,,021 000 001,A@example.com\n")));
        Assert.Equal("Second", Assert.Single(preview.LostTenants).Tenant);
        preview = Value(await _controller.PreviewTenantContacts(File(Header + "1 Test Road,,021 000 001,c@example.com\n")));
        Assert.Equal(new[] { "First", "Second" }, preview.LostTenants.Select(c => c.Tenant));
    }

    [Fact]
    public async Task OnlyATenancyOfTheSamePropertyCanBeChosen()
    {
        await Import("2 Test Road,Eve One,021 000 001,\n");
        var id = (await SingleAsync()).Id;

        Assert.IsType<BadRequestObjectResult>((await _controller.UpdateTenant(id, new() { TenancyId = 10 })).Result);
        Assert.IsType<BadRequestObjectResult>((await _controller.UpdateTenant(id, new() { TenantName = new string('x', 201) })).Result);
        Assert.IsType<NotFoundObjectResult>((await _controller.UpdateTenant(id + 1, new())).Result);
        _context.ChangeTracker.Clear();
        Assert.Equal("Eve One", (await SingleAsync()).Tenant);
    }

    [Fact]
    public void ARenewalTakesTheContactAlongWhenTheTenantsAreTheSame()
    {
        static Tenancy Tenancy(int id, int year, TenancyStatus status, string names = "Ann Example, Bob Example") => new()
        {
            Id = id, TenantNames = names, Status = status, StartDate = new DateOnly(year, 1, 1), EndDate = new DateOnly(year, 12, 31),
        };
        var contact = new TenantContact { TenancyId = 1 };
        var first = Tenancy(1, 2025, TenancyStatus.Ended);

        Assert.Equal(new ContactTenant("Bob example and ANN Example", 3, false), ContactTenants.Resolve(contact,
            [first, Tenancy(2, 2026, TenancyStatus.Renewed), Tenancy(3, 2027, TenancyStatus.Active, "Bob example and ANN Example")]));
        Assert.Equal(new ContactTenant("Ann Example, Bob Example", 1, true), ContactTenants.Resolve(contact,
            [first, Tenancy(2, 2026, TenancyStatus.Active, "Ann Example")]));
        Assert.Equal((1, true), (ContactTenants.Resolve(contact, [first]).TenancyId, ContactTenants.Resolve(contact, [first]).HasLeft));
        Assert.Equal(new ContactTenant(null, null, false), ContactTenants.Resolve(new TenantContact(), [first]));
    }

    private void AddTenancy(int id, string names, string? subUnit = null, TenancyStatus status = TenancyStatus.Active) =>
        _context.Tenancies.Add(new Tenancy { Id = id, PropertyId = 1, TenantNames = names, SubUnit = subUnit, Status = status });

    private async Task Import(string rows) => Value(await _controller.ImportTenantContacts(File(Header + rows)));

    private async Task<List<TenantContactDto>> ListAsync() =>
        Assert.IsType<List<TenantContactDto>>(Assert.IsType<OkObjectResult>((await _controller.GetTenantContacts(null)).Result).Value);

    private async Task<TenantContactDto> SingleAsync() => Assert.Single(await ListAsync());

    private static TenantContactImportResponseDto Value(ActionResult<TenantContactImportResponseDto> result) =>
        Assert.IsType<TenantContactImportResponseDto>(Assert.IsType<OkObjectResult>(result.Result).Value);

    private static FormFile File(string csv)
    {
        var bytes = Encoding.UTF8.GetBytes(csv);
        return new FormFile(new MemoryStream(bytes), 0, bytes.Length, "file", "contacts.csv");
    }
}
