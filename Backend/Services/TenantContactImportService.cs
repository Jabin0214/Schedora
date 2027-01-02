using System.Text;
using System.Text.RegularExpressions;
using InspectionApi.Models;
using InspectionApi.Services.PropertyHub;

namespace InspectionApi.Services
{
    public class TenantContactImportPreview
    {
        public int TotalRows { get; set; }
        public int MatchedRows { get; set; }
        public int SkippedRows { get; set; }
        public List<TenantContactImportMatch> MatchedContacts { get; set; } = new();
        public List<TenantContactImportUnmatched> UnmatchedRows { get; set; } = new();
        /// <summary>Properties the file lists without any phone or email, so their tenant has probably left.</summary>
        public HashSet<int> PropertyIdsWithoutContacts { get; set; } = new();
    }

    public class TenantContactImportSummary
    {
        public int TotalRows { get; set; }
        public int MatchedRows { get; set; }
        public int SkippedRows { get; set; }
        public int MatchedProperties { get; set; }
        public int UnmatchedRows { get; set; }
        public int ExistingRowsToReplace { get; set; }
        public int UnchangedRows { get; set; }
        public int NewOrChangedRows { get; set; }
        public List<TenantContactImportUnmatched> Unmatched { get; set; } = new();
    }

    public class TenantContactImportMatch
    {
        public int PropertyId { get; set; }
        public string PropertyAddress { get; set; } = string.Empty;
        public string SourceAddress { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string LeaseDateEnded { get; set; } = string.Empty;
        /// <summary>The tenants the file names for this phone and email: the file has a row for each tenant, and a group can share them.</summary>
        public List<string> TenantNames { get; } = new();
        // Set by ContactTenants.Assign.
        public string? TenantName { get; set; }
        public int? TenancyId { get; set; }
        public bool IsTenantChosen { get; set; }
    }

    public class TenantContactImportUnmatched
    {
        public string SourceAddress { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string LeaseDateEnded { get; set; } = string.Empty;
    }

    public static class TenantContactImportService
    {
        public static async Task<TenantContactImportPreview> PreviewImportAsync(
            Stream csvStream,
            IEnumerable<Property> properties)
        {
            using var reader = new StreamReader(csvStream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: true);
            var rows = ParseCsv(await reader.ReadToEndAsync());
            var headerIndex = rows.FindIndex(r => r.Count > 0 && string.Equals(r[0], "Property Address Full", StringComparison.OrdinalIgnoreCase));
            if (headerIndex < 0)
                throw new InvalidDataException("CSV header row 'Property Address Full' was not found.");

            var propertyLookup = properties
                .GroupBy(p => NormalizeAddress(p.Address))
                .Where(g => !string.IsNullOrWhiteSpace(g.Key))
                // A transferred property can leave an inactive duplicate; the active one owns the contacts.
                .Select(g => (g.Key, Matches: g.Count(p => p.IsActive) == 1 ? g.Where(p => p.IsActive).ToList() : g.ToList()))
                .Where(g => g.Matches.Count == 1)
                .ToDictionary(g => g.Key, g => g.Matches[0]);
            var header = rows[headerIndex];
            var addressIndex = FindColumn(header, "Property Address Full", "Address");
            var phoneIndex = FindColumn(header, "Tenant Group Phone 1", "Phone");
            var emailIndex = FindColumn(header, "Tenant Group Email", "Tenant Email 1", "Email");
            var leaseEndIndex = FindColumn(header, "Tenant Group Lease Date Ended", "Lease Date Ended");

            var tenantIndex = FindColumn(header, "Tenant Full Name");

            var preview = new TenantContactImportPreview();
            var matchedContacts = new Dictionary<string, TenantContactImportMatch>();
            // Without both columns, a blank cell says nothing about the tenant.
            var hasContactColumns = phoneIndex >= 0 && emailIndex >= 0;
            foreach (var row in rows.Skip(headerIndex + 1))
            {
                if (row.Count == 0 || row.All(string.IsNullOrWhiteSpace))
                    continue;

                var sourceAddress = GetCell(row, addressIndex);
                var phone = GetCell(row, phoneIndex);
                var email = GetCell(row, emailIndex);
                var leaseDateEnded = GetCell(row, leaseEndIndex);
                if (string.IsNullOrWhiteSpace(sourceAddress))
                    continue;

                preview.TotalRows++;
                if (string.IsNullOrWhiteSpace(phone) && string.IsNullOrWhiteSpace(email))
                {
                    preview.SkippedRows++;
                    if (hasContactColumns && propertyLookup.TryGetValue(NormalizeAddress(sourceAddress), out var emptyProperty))
                        preview.PropertyIdsWithoutContacts.Add(emptyProperty.Id);
                    continue;
                }

                if (propertyLookup.TryGetValue(NormalizeAddress(sourceAddress), out var property))
                {
                    RequireMaxLength(sourceAddress, "address", sourceAddress, 200);
                    RequireMaxLength(sourceAddress, "phone", phone, 80);
                    RequireMaxLength(sourceAddress, "email", email, 500);
                    RequireMaxLength(sourceAddress, "lease end date", leaseDateEnded, 50);

                    var key = ContactKey(property.Id, sourceAddress, phone, email, leaseDateEnded);
                    var tenantName = GetCell(row, tenantIndex);
                    RequireMaxLength(sourceAddress, "tenant name", tenantName, 200);
                    if (matchedContacts.TryGetValue(key, out var match))
                    {
                        AddTenantName(match, tenantName);
                        continue;
                    }

                    match = new TenantContactImportMatch
                    {
                        PropertyId = property.Id,
                        PropertyAddress = property.Address,
                        SourceAddress = sourceAddress,
                        Phone = phone,
                        Email = email,
                        LeaseDateEnded = leaseDateEnded
                    };
                    AddTenantName(match, tenantName);
                    matchedContacts.Add(key, match);
                    preview.MatchedContacts.Add(match);
                    continue;
                }

                preview.UnmatchedRows.Add(new TenantContactImportUnmatched
                {
                    SourceAddress = sourceAddress,
                    Phone = phone,
                    Email = email,
                    LeaseDateEnded = leaseDateEnded
                });
            }

            preview.PropertyIdsWithoutContacts.ExceptWith(preview.MatchedContacts.Select(c => c.PropertyId));
            preview.MatchedRows = preview.MatchedContacts.Count;
            return preview;
        }

        // Buildings.StreetAddressKey stores this result. After changing these rules, recalculate the saved
        // keys at startup too, or existing buildings stop matching and duplicates can be added.
        public static string NormalizeAddress(string value)
        {
            var normalized = value.Trim().ToLowerInvariant();
            normalized = Regex.Replace(normalized, @"\(\*\)", " ");
            normalized = Regex.Replace(normalized, @"\bave\b", "avenue");
            normalized = Regex.Replace(normalized, @"\brd\b", "road");
            normalized = Regex.Replace(normalized, @"\bst\b", "street");
            normalized = Regex.Replace(normalized, @"\bdr\b", "drive");
            normalized = Regex.Replace(normalized, @"\bpl\b", "place");
            normalized = Regex.Replace(normalized, @"\bcres\b", "crescent");
            normalized = Regex.Replace(normalized, @"\btce\b", "terrace");
            normalized = Regex.Replace(normalized, @"\bpde\b", "parade");
            normalized = Regex.Replace(normalized, @"\bln\b", "lane");
            normalized = Regex.Replace(normalized, @"[^a-z0-9]+", " ");
            return Regex.Replace(normalized, @"\s+", " ").Trim();
        }

        public static TenantContactImportSummary BuildSummary(
            TenantContactImportPreview preview,
            IEnumerable<TenantContact> existingContacts)
        {
            var matchedPropertyIds = preview.MatchedContacts.Select(c => c.PropertyId).Distinct().ToHashSet();
            var existingForMatchedProperties = existingContacts
                .Where(c => matchedPropertyIds.Contains(c.PropertyId))
                .ToList();
            var existingKeys = existingForMatchedProperties
                .Select(c => ContactKey(c.PropertyId, c.SourceAddress, c.Phone, c.Email, c.LeaseDateEnded))
                .ToHashSet();
            var unchangedRows = preview.MatchedContacts
                .Count(c => existingKeys.Contains(ContactKey(c.PropertyId, c.SourceAddress, c.Phone, c.Email, c.LeaseDateEnded)));

            return new TenantContactImportSummary
            {
                TotalRows = preview.TotalRows,
                MatchedRows = preview.MatchedRows,
                SkippedRows = preview.SkippedRows,
                MatchedProperties = matchedPropertyIds.Count,
                UnmatchedRows = preview.UnmatchedRows.Count,
                ExistingRowsToReplace = existingForMatchedProperties.Count,
                UnchangedRows = unchangedRows,
                NewOrChangedRows = preview.MatchedContacts.Count - unchangedRows,
                Unmatched = preview.UnmatchedRows.Take(200).ToList()
            };
        }

        private static void AddTenantName(TenantContactImportMatch match, string name)
        {
            if (name.Length > 0 && !match.TenantNames.Any(n => ContactTenants.Key(n) == ContactTenants.Key(name)))
                match.TenantNames.Add(name);
        }

        private static string ContactKey(int propertyId, string sourceAddress, string phone, string email, string leaseDateEnded)
        {
            return string.Join("|",
                propertyId,
                NormalizeAddress(sourceAddress),
                phone.Trim().ToLowerInvariant(),
                email.Trim().ToLowerInvariant(),
                leaseDateEnded.Trim().ToLowerInvariant());
        }

        private static void RequireMaxLength(string address, string field, string value, int maxLength)
        {
            if (value.Length > maxLength)
                throw new InvalidDataException(
                    $"The {field} for '{address}' is longer than {maxLength} characters. Shorten it in the CSV and try again.");
        }

        private static string GetCell(IReadOnlyList<string> row, int index)
        {
            if (index < 0)
                return string.Empty;
            return index < row.Count ? row[index].Trim() : string.Empty;
        }

        private static int FindColumn(IReadOnlyList<string> header, params string[] names)
        {
            for (var i = 0; i < header.Count; i++)
            {
                var current = header[i].Trim();
                if (names.Any(name => string.Equals(current, name, StringComparison.OrdinalIgnoreCase)))
                    return i;
            }
            return -1;
        }

        private static List<List<string>> ParseCsv(string csv)
        {
            var rows = new List<List<string>>();
            var row = new List<string>();
            var cell = new StringBuilder();
            var inQuotes = false;

            for (var i = 0; i < csv.Length; i++)
            {
                var ch = csv[i];
                if (inQuotes)
                {
                    if (ch == '"' && i + 1 < csv.Length && csv[i + 1] == '"')
                    {
                        cell.Append('"');
                        i++;
                    }
                    else if (ch == '"')
                    {
                        inQuotes = false;
                    }
                    else
                    {
                        cell.Append(ch);
                    }
                    continue;
                }

                if (ch == '"')
                {
                    inQuotes = true;
                }
                else if (ch == ',')
                {
                    row.Add(cell.ToString());
                    cell.Clear();
                }
                else if (ch == '\n')
                {
                    row.Add(cell.ToString().TrimEnd('\r'));
                    rows.Add(row);
                    row = new List<string>();
                    cell.Clear();
                }
                else
                {
                    cell.Append(ch);
                }
            }

            if (cell.Length > 0 || row.Count > 0)
            {
                row.Add(cell.ToString().TrimEnd('\r'));
                rows.Add(row);
            }

            return rows;
        }
    }
}
