using System.Text.RegularExpressions;
using InspectionApi.Models;

namespace InspectionApi.Services.PropertyHub
{
    /// <param name="Name">Null when nobody knows whose contact it is.</param>
    /// <param name="TenancyId">The tenancy now: after a renewal the new one.</param>
    /// <param name="HasLeft">The contact belongs to a tenancy that has ended, or is marked as former.</param>
    public record ContactTenant(string? Name, int? TenancyId, bool HasLeft);

    /// <summary>
    /// Whose phone number or email a contact is. It comes from the tenant's name in the Palace file or from a
    /// person, and is never guessed: without an exact match nothing is said.
    /// </summary>
    public static class ContactTenants
    {
        private const int MaxNameLength = 200;
        private const int MinPhoneDigits = 6;

        /// <param name="tenancies">Those of the contact's property.</param>
        public static ContactTenant Resolve(TenantContact contact, IEnumerable<Tenancy> tenancies)
        {
            var all = tenancies.ToList();
            var tenancy = all.FirstOrDefault(t => t.Id == contact.TenancyId);
            // A renewal goes on with the same tenants. Each step starts later, so this ends.
            while (tenancy is { Status: TenancyStatus.Renewed or TenancyStatus.Ended })
            {
                var next = all.Where(t => t.Status is TenancyStatus.Active or TenancyStatus.Renewed
                        && TenancyService.Follows(t, tenancy) && SameTenants(t, tenancy))
                    .GroupBy(t => t.StartDate).MinBy(g => g.Key)?.ToList();
                if (next is not { Count: 1 }) break;
                tenancy = next[0];
            }
            return new ContactTenant(contact.TenantName ?? tenancy?.TenantNames, tenancy?.Id,
                contact.IsFormer || tenancy?.Status == TenancyStatus.Ended);
        }

        /// <summary>
        /// Sets the tenant of each row that an import is about to save. What a person chose for the same phone
        /// number or email wins over the file.
        /// </summary>
        /// <param name="existing">The contacts that the import replaces.</param>
        /// <param name="tenancies">Those of the same properties.</param>
        /// <returns>The contacts whose tenant a person chose and for which no row takes that over.</returns>
        public static List<TenantContact> Assign(
            IEnumerable<TenantContactImportMatch> rows, IEnumerable<TenantContact> existing, IEnumerable<Tenancy> tenancies)
        {
            var active = tenancies.Where(t => t.Status == TenancyStatus.Active).ToLookup(t => t.PropertyId);
            var saved = existing.ToLookup(c => c.PropertyId);
            var kept = new HashSet<TenantContact>();
            foreach (var row in rows)
            {
                var same = FindSame(row, saved[row.PropertyId]);
                if (same.Count > 0 && same.All(c => c.IsTenantChosen)
                    && same.All(c => c.TenancyId == same[0].TenancyId && c.TenantName == same[0].TenantName))
                {
                    (row.TenancyId, row.TenantName, row.IsTenantChosen) = (same[0].TenancyId, same[0].TenantName, true);
                    kept.UnionWith(same);
                    continue;
                }

                var names = string.Join(", ", row.TenantNames);
                row.TenantName = names.Length is 0 or > MaxNameLength ? null : names;
                row.TenancyId = FindTenancy(row.TenantNames, active[row.PropertyId]);
            }
            return saved.SelectMany(c => c)
                .Where(c => c.IsTenantChosen && (c.TenancyId != null || c.TenantName != null) && !kept.Contains(c))
                .ToList();
        }

        /// <summary>The only tenancy that names any of these tenants, if it names all of them.</summary>
        private static int? FindTenancy(IReadOnlyCollection<string> names, IEnumerable<Tenancy> active)
        {
            var wanted = names.Select(Key).ToList();
            var found = active.Select(t => (t.Id, Names: Names(t))).Where(t => wanted.Any(t.Names.Contains)).ToList();
            return found.Count == 1 && wanted.All(found[0].Names.Contains) ? found[0].Id : null;
        }

        /// <summary>Saved contacts with the same phone and email, or else those that share a number or an address.</summary>
        private static List<TenantContact> FindSame(TenantContactImportMatch row, IEnumerable<TenantContact> saved)
        {
            var (phones, emails) = (Phones(row.Phone), Emails(row.Email));
            var sharing = saved
                .Select(c => (Contact: c, Phones: Phones(c.Phone), Emails: Emails(c.Email)))
                .Where(c => c.Phones.Overlaps(phones) || c.Emails.Overlaps(emails))
                .ToList();
            var equal = sharing.Where(c => c.Phones.SetEquals(phones) && c.Emails.SetEquals(emails)).ToList();
            return (equal.Count > 0 ? equal : sharing).Select(c => c.Contact).ToList();
        }

        private static HashSet<string> Phones(string text) =>
            Regex.Split(text, @"[;,/|\r\n]+").Select(ContactSearch.NormalizePhone).Where(p => p.Length >= MinPhoneDigits).ToHashSet();

        private static HashSet<string> Emails(string text) =>
            Regex.Split(text.ToLowerInvariant(), @"[;,\s]+").Where(e => e.Length > 0).ToHashSet();

        private static bool SameTenants(Tenancy a, Tenancy b) =>
            Split(a.TenantNames) is { Count: > 0 } names && names.SetEquals(Split(b.TenantNames));

        /// <summary>Each tenant, and the whole text for a name that holds a separator itself.</summary>
        private static HashSet<string> Names(Tenancy tenancy) => [.. Split(tenancy.TenantNames), Key(tenancy.TenantNames ?? string.Empty)];

        private static HashSet<string> Split(string? names) =>
            Regex.Split(names ?? string.Empty, @"[,;&+/\r\n]+|\s+and\s+", RegexOptions.IgnoreCase)
                .Select(Key).Where(name => name.Length > 0).ToHashSet();

        /// <summary>A name for comparing: only capitals and spaces may differ.</summary>
        internal static string Key(string name) => Regex.Replace(name.Trim(), @"\s+", " ").ToLowerInvariant();
    }
}
