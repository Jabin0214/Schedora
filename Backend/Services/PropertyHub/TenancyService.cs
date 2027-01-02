using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services.PropertyHub
{
    public interface ITenancyService
    {
        /// <summary>Newest first. Null when the property does not exist.</summary>
        Task<IReadOnlyList<TenancyDto>?> GetForPropertyAsync(int propertyId, CancellationToken cancellationToken = default);
        /// <summary>Null when the tenancy does not exist.</summary>
        Task<TenancyDto?> GetAsync(int id, CancellationToken cancellationToken = default);
        /// <summary>Null when the property does not exist.</summary>
        /// <exception cref="ArgumentException">The input is invalid.</exception>
        Task<TenancyDto?> CreateAsync(int propertyId, TenancyInputDto input, CancellationToken cancellationToken = default);
        /// <summary>Null when the tenancy does not exist.</summary>
        /// <exception cref="ArgumentException">The input is invalid.</exception>
        Task<TenancyDto?> UpdateAsync(int id, TenancyInputDto input, CancellationToken cancellationToken = default);
        /// <summary>
        /// Active tenancies of managed properties that have passed their end date or reach it within the
        /// given number of New Zealand days, earliest first.
        /// </summary>
        Task<IReadOnlyList<ExpiringTenancyDto>> GetExpiringAsync(int days, CancellationToken cancellationToken = default);
    }

    public class TenancyService(AppDbContext context, TimeProvider? clock = null) : ITenancyService
    {
        private readonly TimeProvider _clock = clock ?? TimeProvider.System;

        public async Task<IReadOnlyList<TenancyDto>?> GetForPropertyAsync(int propertyId, CancellationToken cancellationToken = default)
        {
            if (!await context.Properties.AnyAsync(p => p.Id == propertyId, cancellationToken)) return null;
            var tenancies = await context.Tenancies
                .AsNoTracking()
                .Where(t => t.PropertyId == propertyId)
                .ToListAsync(cancellationToken);
            return tenancies
                .OrderByDescending(t => t.StartDate ?? t.EndDate ?? DateOnly.MinValue)
                .ThenByDescending(t => t.Id)
                .Select(t => Fill(new TenancyDto(), t))
                .ToList();
        }

        public async Task<TenancyDto?> GetAsync(int id, CancellationToken cancellationToken = default)
        {
            var tenancy = await context.Tenancies.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id, cancellationToken);
            return tenancy == null ? null : Fill(new TenancyDto(), tenancy);
        }

        public async Task<TenancyDto?> CreateAsync(int propertyId, TenancyInputDto input, CancellationToken cancellationToken = default)
        {
            if (!await context.Properties.AnyAsync(p => p.Id == propertyId, cancellationToken)) return null;
            var tenancy = new Tenancy { PropertyId = propertyId };
            context.Tenancies.Add(tenancy);
            return await ApplyAndSaveAsync(tenancy, input, cancellationToken);
        }

        public async Task<TenancyDto?> UpdateAsync(int id, TenancyInputDto input, CancellationToken cancellationToken = default)
        {
            var tenancy = await context.Tenancies.FirstOrDefaultAsync(t => t.Id == id, cancellationToken);
            return tenancy == null ? null : await ApplyAndSaveAsync(tenancy, input, cancellationToken);
        }

        public async Task<IReadOnlyList<ExpiringTenancyDto>> GetExpiringAsync(int days, CancellationToken cancellationToken = default)
        {
            var today = PropertyHubStore.NzToday(_clock);
            var until = today.AddDays(days);
            var tenancies = await context.Tenancies
                .AsNoTracking()
                .Where(t => t.Status == TenancyStatus.Active && t.EndDate != null && t.EndDate <= until && t.Property!.IsActive)
                .Select(t => new { Tenancy = t, t.Property!.Address })
                .ToListAsync(cancellationToken);

            return tenancies
                .Select(t => Fill(new ExpiringTenancyDto
                {
                    PropertyAddress = t.Address,
                    DaysLeft = t.Tenancy.EndDate!.Value.DayNumber - today.DayNumber,
                }, t.Tenancy))
                .OrderBy(t => t.DaysLeft)
                .ThenBy(t => t.PropertyAddress, StringComparer.OrdinalIgnoreCase)
                .ThenBy(t => t.Id)
                .ToList();
        }

        private async Task<TenancyDto> ApplyAndSaveAsync(Tenancy tenancy, TenancyInputDto input, CancellationToken cancellationToken)
        {
            tenancy.SubUnit = PropertyHubStore.Text(input.SubUnit, tenancy.SubUnit);
            tenancy.TenantNames = PropertyHubStore.Text(input.TenantNames, tenancy.TenantNames);
            tenancy.StartDate = input.StartDate.Or(tenancy.StartDate);
            tenancy.EndDate = input.EndDate.Or(tenancy.EndDate);
            tenancy.Weeks = input.Weeks.Or(tenancy.Weeks);
            tenancy.WeeklyRent = input.WeeklyRent.Or(tenancy.WeeklyRent);
            tenancy.Bond = input.Bond.Or(tenancy.Bond);
            tenancy.RentInAdvance = input.RentInAdvance.Or(tenancy.RentInAdvance);
            tenancy.Status = input.Status.Or(tenancy.Status);
            tenancy.RenewalStatus = input.RenewalStatus.Or(tenancy.RenewalStatus);
            tenancy.DocumentPath = PropertyHubStore.Text(input.DocumentPath, tenancy.DocumentPath);
            tenancy.Notes = PropertyHubStore.Text(input.Notes, tenancy.Notes);
            tenancy.Source = PropertyHubStore.Text(input.Source, tenancy.Source);
            tenancy.VerifiedOn = input.VerifiedOn.Or(tenancy.VerifiedOn);

            await PropertyHubStore.SaveAsync(context, tenancy, t => t.UpdatedAt = _clock.GetUtcNow(),
                "Someone else saved this tenancy at the same moment. Try again.", Check, cancellationToken);
            return Fill(new TenancyDto(), tenancy);
        }

        internal static string? Check(Tenancy tenancy)
        {
            if (tenancy.EndDate < tenancy.StartDate)
                return "The end date is before the start date.";
            // The database would round these without saying so.
            if (new[] { tenancy.WeeklyRent, tenancy.Bond, tenancy.RentInAdvance }.Any(a => a != null && decimal.Round(a.Value, 2) != a))
                return "Amounts can have at most two decimals.";
            if (tenancy.DocumentPath is { } path
                && (path[0] is '/' or '\\' or '~' || path.Contains(':') || path.Split('/', '\\').Contains("..")))
                return "The document path must be relative to the agreements folder.";
            return null;
        }

        private static TDto Fill<TDto>(TDto dto, Tenancy tenancy) where TDto : TenancyDto
        {
            dto.Id = tenancy.Id;
            dto.PropertyId = tenancy.PropertyId;
            dto.SubUnit = tenancy.SubUnit;
            dto.TenantNames = tenancy.TenantNames;
            dto.StartDate = tenancy.StartDate;
            dto.EndDate = tenancy.EndDate;
            dto.Weeks = tenancy.Weeks;
            dto.WeeklyRent = tenancy.WeeklyRent;
            dto.Bond = tenancy.Bond;
            dto.RentInAdvance = tenancy.RentInAdvance;
            dto.Status = tenancy.Status;
            dto.RenewalStatus = tenancy.RenewalStatus;
            dto.DocumentPath = tenancy.DocumentPath;
            dto.Notes = tenancy.Notes;
            dto.Source = tenancy.Source;
            dto.VerifiedOn = tenancy.VerifiedOn;
            dto.UpdatedAt = tenancy.UpdatedAt;
            return dto;
        }
    }
}
