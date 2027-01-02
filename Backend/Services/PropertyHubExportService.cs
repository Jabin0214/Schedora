using System.Text.Encodings.Web;
using System.Text.Json;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services
{
    public interface IPropertyHubExportService
    {
        /// <summary>Everything that is saved, as a file that the import takes. The order is always the same.</summary>
        Task<PropertyHubExport> RunAsync(CancellationToken cancellationToken = default);
    }

    /// <summary>The file, its date in New Zealand and how many entries it has.</summary>
    public sealed record PropertyHubExport(byte[] Content, DateOnly Date, int Buildings, int PropertyDetails, int Tenancies, int LeftOut);

    public class PropertyHubExportService(AppDbContext context, TimeProvider? clock = null) : IPropertyHubExportService
    {
        // One field on each line and Chinese text as it is, so that two exports can be compared.
        private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
        {
            WriteIndented = true,
            NewLine = "\n",
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        };

        private readonly TimeProvider _clock = clock ?? TimeProvider.System;

        public async Task<PropertyHubExport> RunAsync(CancellationToken cancellationToken = default)
        {
            // All lists from the same moment.
            await using var transaction = context.Database.IsRelational()
                ? await context.Database.BeginTransactionAsync(System.Data.IsolationLevel.RepeatableRead, cancellationToken) : null;
            var properties = await context.Properties.AsNoTracking()
                .Select(p => new Property { Id = p.Id, Address = p.Address, IsActive = p.IsActive })
                .ToDictionaryAsync(p => p.Id, cancellationToken);
            var buildings = await context.Buildings.AsNoTracking().ToListAsync(cancellationToken);
            var details = await context.PropertyDetails.AsNoTracking().ToListAsync(cancellationToken);
            var tenancies = await context.Tenancies.AsNoTracking().ToListAsync(cancellationToken);

            var streetAddresses = buildings.ToDictionary(b => b.Id, b => b.StreetAddress);
            var byAddress = properties.Values.ToLookup(p => Key(p.Address));
            // An address that the import takes for another property would put the entry there.
            bool IsSomeoneElses(int propertyId) =>
                PropertyHubImportService.PropertyFor(byAddress[Key(properties[propertyId].Address)]) is { } found && found.Id != propertyId;

            var leftOut = new List<object>();
            List<T> Keep<T>(string list, IEnumerable<T> records, Func<T, int> propertyId)
            {
                var (kept, others) = (new List<T>(), new List<T>());
                foreach (var record in records) (IsSomeoneElses(propertyId(record)) ? others : kept).Add(record);
                leftOut.AddRange(others.Select(record => new
                {
                    List = list,
                    PropertyAddress = properties[propertyId(record)].Address,
                    Reason = "This property is no longer managed, and a managed one has the same address.",
                }));
                return kept;
            }

            buildings = buildings.OrderBy(b => b.StreetAddressKey, StringComparer.Ordinal).ToList();
            details = Keep("propertyDetails", details
                .OrderBy(d => Key(properties[d.PropertyId].Address), StringComparer.Ordinal).ThenBy(d => d.PropertyId), d => d.PropertyId);
            tenancies = Keep("tenancies", tenancies
                .OrderBy(t => Key(properties[t.PropertyId].Address), StringComparer.Ordinal).ThenBy(t => t.PropertyId)
                .ThenBy(t => t.SubUnit, StringComparer.Ordinal).ThenBy(t => t.StartDate).ThenBy(t => t.Id), t => t.PropertyId);

            var today = PropertyHubStore.NzToday(_clock);
            var file = new Dictionary<string, object>
            {
                ["version"] = PropertyHubImportService.SupportedVersion,
                ["generatedOn"] = today,
                [PropertyHubImportService.BuildingList] = buildings.Select(b => Entry<BuildingInputDto>(b, [])).ToList(),
                [PropertyHubImportService.DetailsList] = details.Select(d => Entry<PropertyDetailsInputDto>(d, new()
                {
                    ["propertyAddress"] = properties[d.PropertyId].Address,
                    ["buildingStreetAddress"] = d.BuildingId is { } id ? streetAddresses[id] : null,
                })).ToList(),
                [PropertyHubImportService.TenancyList] = tenancies.Select(t => Entry<TenancyInputDto>(t, new()
                {
                    ["propertyAddress"] = properties[t.PropertyId].Address,
                })).ToList(),
            };
            if (leftOut.Count > 0) file["leftOut"] = leftOut;
            return new(JsonSerializer.SerializeToUtf8Bytes(file, Json), today, buildings.Count, details.Count, tenancies.Count, leftOut.Count);
        }

        private static string Key(string address) => TenantContactImportService.NormalizeAddress(address);

        /// <summary>The fields that the import knows, without the empty ones, which mean the same there as missing ones.</summary>
        private static Dictionary<string, object> Entry<TInput>(object record, Dictionary<string, object?> keys)
        {
            foreach (var name in typeof(TInput).GetProperties().Select(p => p.Name).Where(name => name != nameof(PropertyDetails.BuildingId)))
                keys[JsonNamingPolicy.CamelCase.ConvertName(name)] = record.GetType().GetProperty(name)!.GetValue(record);
            return keys.Where(f => f.Value is not (null or "")).ToDictionary(f => f.Key, f => f.Value!);
        }
    }
}
