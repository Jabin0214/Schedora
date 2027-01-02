using InspectionApi.Models;
using InspectionApi.Services;

namespace Backend.Tests;

public class TenantContactSummaryFormatterTests
{
    [Fact]
    public void FormatsPhoneAndEmailTogetherForFirstTenantContact()
    {
        var contacts = new[]
        {
            new TenantContact
            {
                Phone = "0204253207",
                Email = "tenant@example.com"
            }
        };

        var summary = TenantContactSummaryFormatter.Summarize(contacts, []);

        Assert.Equal("0204253207 · tenant@example.com", summary.Text);
    }

    [Fact]
    public void NamesTheFirstTenantWhoStillLivesThere()
    {
        var tenancies = new[]
        {
            new Tenancy { Id = 1, TenantNames = "Gone", Status = TenancyStatus.Ended },
            new Tenancy { Id = 2, TenantNames = "Ann, Bob", Status = TenancyStatus.Active },
        };
        var contacts = new[]
        {
            new TenantContact { Id = 4, Phone = "024" },
            new TenantContact { Id = 1, Phone = "021", TenancyId = 1 },
            new TenantContact { Id = 2, Phone = "022", TenancyId = 2, TenantName = "Bob" },
            new TenantContact { Id = 3, Phone = "023", TenancyId = 2 },
        };

        Assert.Equal(new TenantContactSummary(3, "Bob · 022"), TenantContactSummaryFormatter.Summarize(contacts, tenancies));
        Assert.Equal("Ann, Bob · 023", TenantContactSummaryFormatter.Summarize([contacts[3]], tenancies).Text);
    }

    [Fact]
    public void SaysWhenOnlyFormerTenantsAreLeft()
    {
        var tenancies = new[] { new Tenancy { Id = 1, TenantNames = "Gone", Status = TenancyStatus.Ended } };
        var former = new TenantContactSummary(0, "Former tenant");

        Assert.Equal(former, TenantContactSummaryFormatter.Summarize([new TenantContact { Phone = "021", TenancyId = 1 }], tenancies));
        Assert.Equal(former, TenantContactSummaryFormatter.Summarize([new TenantContact { Phone = "021", IsFormer = true }], []));
        Assert.Equal(new TenantContactSummary(0, null), TenantContactSummaryFormatter.Summarize([], tenancies));
    }
}
