using System.Linq.Expressions;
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
        /// <exception cref="ChangedMeanwhileException">The record does not have the expected UpdatedAt.</exception>
        Task<TenancyDto?> UpdateAsync(int id, TenancyInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt = default,
            CancellationToken cancellationToken = default);
        /// <summary>
        /// Active tenancies of managed properties that have passed their end date or reach it within the
        /// given number of New Zealand days, earliest first.
        /// </summary>
        Task<IReadOnlyList<ExpiringTenancyDto>> GetExpiringAsync(int days, CancellationToken cancellationToken = default);
        /// <summary>
        /// Renewed tenancies of managed properties with an end date but no tenancy that follows, earliest first.
        /// </summary>
        Task<IReadOnlyList<ExpiringTenancyDto>> GetUnrecordedRenewalsAsync(CancellationToken cancellationToken = default);
    }

    public class TenancyService(AppDbContext context, TimeProvider? clock = null) : ITenancyService
    {
        private const int MaxHandoverDays = 31;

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
            return await ApplyAndSaveAsync(tenancy, input, default, cancellationToken);
        }

        public async Task<TenancyDto?> UpdateAsync(int id, TenancyInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt = default,
            CancellationToken cancellationToken = default)
        {
            var tenancy = await context.Tenancies.FirstOrDefaultAsync(t => t.Id == id, cancellationToken);
            return tenancy == null ? null : await ApplyAndSaveAsync(tenancy, input, expectedUpdatedAt, cancellationToken);
        }

        public async Task<IReadOnlyList<ExpiringTenancyDto>> GetExpiringAsync(int days, CancellationToken cancellationToken = default)
        {
            var until = PropertyHubStore.NzToday(_clock).AddDays(days);
            return (await GetWithNextAsync(t => t.Status == TenancyStatus.Active && t.EndDate <= until, cancellationToken))
                .Select(t => t.Dto)
                .ToList();
        }

        public async Task<IReadOnlyList<ExpiringTenancyDto>> GetUnrecordedRenewalsAsync(CancellationToken cancellationToken = default) =>
            (await GetWithNextAsync(t => t.Status == TenancyStatus.Renewed, cancellationToken))
                .Where(t => !t.HasNext)
                .Select(t => t.Dto)
                .ToList();

        private async Task<IReadOnlyList<(ExpiringTenancyDto Dto, bool HasNext)>> GetWithNextAsync(
            Expression<Func<Tenancy, bool>> filter, CancellationToken cancellationToken)
        {
            var today = PropertyHubStore.NzToday(_clock);
            var found = context.Tenancies.AsNoTracking().Where(t => t.EndDate != null && t.IsPeriodic != true && t.Property!.IsActive).Where(filter);
            var tenancies = await found.Select(t => new { Tenancy = t, t.Property!.Address }).ToListAsync(cancellationToken);
            var others = (await context.Tenancies
                    .AsNoTracking()
                    .Where(t => t.StartDate != null && found.Any(f => f.PropertyId == t.PropertyId))
                    .ToListAsync(cancellationToken))
                .ToLookup(t => t.PropertyId);

            return tenancies
                .Select(t =>
                {
                    var next = others[t.Tenancy.PropertyId].Where(other => Follows(other, t.Tenancy)).ToList();
                    return (Dto: Fill(new ExpiringTenancyDto
                    {
                        PropertyAddress = t.Address,
                        DaysLeft = t.Tenancy.EndDate!.Value.DayNumber - today.DayNumber,
                        NextTenancyStart = next.Where(n => n.Status == TenancyStatus.Active).Min(n => n.StartDate),
                    }, t.Tenancy), HasNext: next.Count > 0);
                })
                .OrderBy(t => t.Dto.DaysLeft)
                .ThenBy(t => t.Dto.PropertyAddress, StringComparer.OrdinalIgnoreCase)
                .ThenBy(t => t.Dto.Id)
                .ToList();
        }

        /// <summary>
        /// Whether a tenancy takes over from another one: the same part of the property, or one of them is for
        /// all of it, and it starts around the end of the other or later. People who share a property can have
        /// tenancies side by side, so one that started long before the other ends does not count.
        /// </summary>
        internal static bool Follows(Tenancy next, Tenancy previous) =>
            next.Id != previous.Id
            && (next.SubUnit == null || previous.SubUnit == null
                || string.Equals(next.SubUnit, previous.SubUnit, StringComparison.OrdinalIgnoreCase))
            && (previous.StartDate == null || next.StartDate > previous.StartDate)
            && next.StartDate >= previous.EndDate?.AddDays(-MaxHandoverDays);

        private async Task<TenancyDto> ApplyAndSaveAsync(
            Tenancy tenancy, TenancyInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt, CancellationToken cancellationToken)
        {
            tenancy.SubUnit = PropertyHubStore.Text(input.SubUnit, tenancy.SubUnit);
            tenancy.TenantNames = PropertyHubStore.Text(input.TenantNames, tenancy.TenantNames);
            tenancy.StartDate = input.StartDate.Or(tenancy.StartDate);
            tenancy.EndDate = input.EndDate.Or(tenancy.EndDate);
            tenancy.IsPeriodic = input.IsPeriodic.Or(tenancy.IsPeriodic);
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
            tenancy.NotApplicable = PropertyHubStore.Text(input.NotApplicable, tenancy.NotApplicable);

            await PropertyHubStore.SaveAsync(context, tenancy, _clock,
                "Someone else saved this tenancy at the same moment. Try again.", Check, expectedUpdatedAt, cancellationToken);
            return Fill(new TenancyDto(), tenancy);
        }

        internal static string? Check(Tenancy tenancy)
        {
            if (tenancy.EndDate < tenancy.StartDate)
                return "The end date is before the start date.";
            // The database would round these without saying so.
            if (new[] { tenancy.WeeklyRent, tenancy.Bond, tenancy.RentInAdvance }.Any(a => a != null && decimal.Round(a.Value, 2) != a))
                return "Amounts can have at most two decimals.";
            return tenancy.DocumentPath is { } path && !PropertyHubStore.IsRelativePath(path)
                ? "The document path must be relative to the agreements folder." : null;
        }

        private static TDto Fill<TDto>(TDto dto, Tenancy tenancy) where TDto : TenancyDto
        {
            dto.Id = tenancy.Id;
            dto.PropertyId = tenancy.PropertyId;
            dto.SubUnit = tenancy.SubUnit;
            dto.TenantNames = tenancy.TenantNames;
            dto.StartDate = tenancy.StartDate;
            dto.EndDate = tenancy.EndDate;
            dto.IsPeriodic = tenancy.IsPeriodic;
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
            dto.NotApplicable = tenancy.NotApplicable;
            dto.UpdatedAt = tenancy.UpdatedAt;
            return dto;
        }
    }
}
