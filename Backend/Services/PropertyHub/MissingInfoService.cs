using System.Globalization;
using System.Reflection;
using System.Text.Json;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services.PropertyHub
{
    public interface IMissingInfoService
    {
        /// <summary>
        /// Buildings, room details and active tenancies of managed properties with an important field that is
        /// empty, also those where it is marked as not applicable. Which fields count is declared on the entities.
        /// </summary>
        Task<IReadOnlyList<MissingInfoDto>> GetAsync(CancellationToken cancellationToken = default);
    }

    public class MissingInfoService(AppDbContext context) : IMissingInfoService
    {
        public async Task<IReadOnlyList<MissingInfoDto>> GetAsync(CancellationToken cancellationToken = default)
        {
            var properties = await context.Properties.AsNoTracking()
                .Where(p => p.IsActive)
                .Select(p => new { p.Id, p.Address })
                .ToListAsync(cancellationToken);
            var details = await context.PropertyDetails.AsNoTracking()
                .Where(d => d.Property!.IsActive)
                .ToDictionaryAsync(d => d.PropertyId, cancellationToken);
            var tenancies = await context.Tenancies.AsNoTracking()
                .Where(t => t.Status == TenancyStatus.Active && t.Property!.IsActive)
                .ToListAsync(cancellationToken);
            var buildings = await context.Buildings.AsNoTracking()
                .Where(b => b.Units.Any(u => u.Property!.IsActive))
                .ToListAsync(cancellationToken);

            var addresses = properties.ToDictionary(p => p.Id, p => p.Address);
            var found = buildings
                .Select(b => Find(b, new() { Kind = MissingInfoKind.Building, Id = b.Id, Title = b.Name ?? b.StreetAddress, UpdatedAt = b.UpdatedAt }))
                .Concat(properties.Select(p =>
                {
                    var saved = details.GetValueOrDefault(p.Id);
                    return Find(saved ?? new PropertyDetails(), new()
                    {
                        Kind = MissingInfoKind.Property, Id = p.Id, PropertyId = p.Id, Title = p.Address, UpdatedAt = saved?.UpdatedAt,
                    });
                }))
                .Concat(tenancies.Select(t => Find(t, new()
                {
                    Kind = MissingInfoKind.Tenancy, Id = t.Id, PropertyId = t.PropertyId, Title = addresses[t.PropertyId], UpdatedAt = t.UpdatedAt,
                    Detail = string.Join(" · ", new[] { t.SubUnit, t.TenantNames, t.StartDate is { } start ? string.Create(CultureInfo.InvariantCulture, $"from {start:d MMM yyyy}") : null }.Where(x => x != null)),
                })));
            return found
                .Where(m => m.Missing.Count + m.NotApplicable.Count > 0)
                .OrderBy(m => m.Kind)
                .ThenBy(m => m.Title, StringComparer.OrdinalIgnoreCase)
                .ThenBy(m => m.Id)
                .ToList();
        }

        private static MissingInfoDto Find<T>(T record, MissingInfoDto result) where T : class
        {
            var notApplicable = typeof(T).GetProperty(nameof(Tenancy.NotApplicable))!;
            var marked = FieldNamesAttribute.Split((string?)notApplicable.GetValue(record));
            foreach (var property in notApplicable.GetCustomAttribute<FieldNamesAttribute>()!.Names
                         .Select(name => typeof(T).GetProperties().Single(p => JsonNamingPolicy.CamelCase.ConvertName(p.Name) == name)))
            {
                if (property.GetValue(record) is not (null or "")) continue;
                if (record is Tenancy { IsPeriodic: true } && property.Name == nameof(Tenancy.EndDate)) continue;
                // Carparks and storage units usually have no door key.
                if (record is PropertyDetails { UnitType: not UnitType.Room } && property.Name == nameof(PropertyDetails.DoorKeys)) continue;
                var name = JsonNamingPolicy.CamelCase.ConvertName(property.Name);
                (marked.Contains(name) ? result.NotApplicable : result.Missing).Add(name);
            }
            return result;
        }
    }
}
