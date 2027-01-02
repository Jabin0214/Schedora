using InspectionApi.Models;
using InspectionApi.Services.PropertyHub;

namespace InspectionApi.Services
{
    /// <param name="Count">Contacts of tenants who live there now.</param>
    /// <param name="Text">The first of them, or that only former tenants are left. Null without any contact.</param>
    public record TenantContactSummary(int Count, string? Text);

    public static class TenantContactSummaryFormatter
    {
        public const string OnlyFormer = "Former tenant";

        /// <param name="tenancies">Those of the contacts' property.</param>
        public static TenantContactSummary Summarize(IEnumerable<TenantContact> contacts, IEnumerable<Tenancy> tenancies)
        {
            var usable = contacts
                .Where(c => !string.IsNullOrWhiteSpace(c.Phone) || !string.IsNullOrWhiteSpace(c.Email))
                .OrderBy(c => c.Id)
                .Select(c => (Contact: c, Tenant: ContactTenants.Resolve(c, tenancies)))
                .ToList();
            var current = usable.Where(c => !c.Tenant.HasLeft).ToList();
            if (current.Count == 0) return new(0, usable.Count > 0 ? OnlyFormer : null);

            var parts = new[] { current[0].Tenant.Name, current[0].Contact.Phone, current[0].Contact.Email }
                .Where(value => !string.IsNullOrWhiteSpace(value))
                .Select(value => value!.Trim());
            return new(current.Count, string.Join(" · ", parts));
        }
    }
}
