using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services.PropertyHub
{
    public interface IPropertyDetailsService
    {
        /// <summary>Null when the property does not exist; empty values when nothing is recorded for it.</summary>
        Task<PropertyDetailsDto?> GetAsync(int propertyId, CancellationToken cancellationToken = default);
        /// <summary>Null when the property does not exist.</summary>
        /// <exception cref="ArgumentException">The input is invalid.</exception>
        /// <exception cref="ChangedMeanwhileException">The record does not have the expected UpdatedAt.</exception>
        Task<PropertyDetailsDto?> UpdateAsync(int propertyId, PropertyDetailsInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt = default,
            CancellationToken cancellationToken = default);
    }

    public class PropertyDetailsService(AppDbContext context, TimeProvider? clock = null) : IPropertyDetailsService
    {
        private readonly TimeProvider _clock = clock ?? TimeProvider.System;

        public async Task<PropertyDetailsDto?> GetAsync(int propertyId, CancellationToken cancellationToken = default)
        {
            var details = await context.PropertyDetails
                .AsNoTracking()
                .Include(d => d.Building)
                .FirstOrDefaultAsync(d => d.PropertyId == propertyId, cancellationToken);
            if (details != null) return await ToDtoAsync(details, cancellationToken);
            return await context.Properties.AnyAsync(p => p.Id == propertyId, cancellationToken)
                ? new PropertyDetailsDto { PropertyId = propertyId }
                : null;
        }

        public async Task<PropertyDetailsDto?> UpdateAsync(
            int propertyId, PropertyDetailsInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt = default,
            CancellationToken cancellationToken = default)
        {
            if (!await context.Properties.AnyAsync(p => p.Id == propertyId, cancellationToken)) return null;

            var buildingId = input.BuildingId.Value;
            if (buildingId != null && !await context.Buildings.AnyAsync(b => b.Id == buildingId, cancellationToken))
                throw new ArgumentException("This building does not exist.");

            var details = await context.PropertyDetails.FirstOrDefaultAsync(d => d.PropertyId == propertyId, cancellationToken);
            // Two people can record the first details at once. The second one waits here and then finds the row.
            await using var transaction = details == null && context.Database.IsRelational()
                ? await context.Database.BeginTransactionAsync(cancellationToken) : null;
            if (transaction != null)
            {
                await context.Database.ExecuteSqlAsync(
                    $@"SELECT 1 FROM ""Properties"" WHERE ""Id"" = {propertyId} FOR NO KEY UPDATE", cancellationToken);
                details = await context.PropertyDetails.FirstOrDefaultAsync(d => d.PropertyId == propertyId, cancellationToken);
            }
            if (details == null)
            {
                details = new PropertyDetails { PropertyId = propertyId };
                context.PropertyDetails.Add(details);
            }
            details.BuildingId = input.BuildingId.Or(details.BuildingId);
            details.UnitNumber = PropertyHubStore.Text(input.UnitNumber, details.UnitNumber);
            details.UnitType = input.UnitType.Or(details.UnitType);
            details.DwellingType = PropertyHubStore.Text(input.DwellingType, details.DwellingType);
            details.Bedrooms = input.Bedrooms.Or(details.Bedrooms);
            details.MaxPersons = input.MaxPersons.Or(details.MaxPersons);
            details.DoorKeys = PropertyHubStore.Text(input.DoorKeys, details.DoorKeys);
            details.AccessTag = PropertyHubStore.Text(input.AccessTag, details.AccessTag);
            details.Letterbox = PropertyHubStore.Text(input.Letterbox, details.Letterbox);
            details.Carpark = PropertyHubStore.Text(input.Carpark, details.Carpark);
            details.CarparkRemote = PropertyHubStore.Text(input.CarparkRemote, details.CarparkRemote);
            details.Chattels = PropertyHubStore.Text(input.Chattels, details.Chattels);
            details.UtilityOverrides = PropertyHubStore.Text(input.UtilityOverrides, details.UtilityOverrides);
            details.PaymentReference = PropertyHubStore.Text(input.PaymentReference, details.PaymentReference);
            details.Source = PropertyHubStore.Text(input.Source, details.Source);
            details.VerifiedOn = input.VerifiedOn.Or(details.VerifiedOn);
            details.NotApplicable = PropertyHubStore.Text(input.NotApplicable, details.NotApplicable);

            await PropertyHubStore.SaveAsync(context, details, _clock,
                "Someone else saved this property at the same moment. Try again.", null, expectedUpdatedAt, cancellationToken);
            if (transaction != null) await transaction.CommitAsync(cancellationToken);
            return await GetAsync(propertyId, cancellationToken);
        }

        private async Task<PropertyDetailsDto> ToDtoAsync(PropertyDetails details, CancellationToken cancellationToken)
        {
            var dto = new PropertyDetailsDto { PropertyId = details.PropertyId };
            dto.BuildingId = details.BuildingId;
            dto.UnitNumber = details.UnitNumber;
            dto.UnitType = details.UnitType;
            dto.DwellingType = details.DwellingType;
            dto.Bedrooms = details.Bedrooms;
            dto.MaxPersons = details.MaxPersons;
            dto.DoorKeys = details.DoorKeys;
            dto.AccessTag = details.AccessTag;
            dto.Letterbox = details.Letterbox;
            dto.Carpark = details.Carpark;
            dto.CarparkRemote = details.CarparkRemote;
            dto.Chattels = details.Chattels;
            dto.UtilityOverrides = details.UtilityOverrides;
            dto.PaymentReference = details.PaymentReference;
            dto.Source = details.Source;
            dto.VerifiedOn = details.VerifiedOn;
            dto.NotApplicable = details.NotApplicable;
            dto.UpdatedAt = details.UpdatedAt;
            if (details.Building != null)
                dto.Building = BuildingService.ToDto(details.Building, await context.PropertyDetails
                    .CountAsync(d => d.BuildingId == details.BuildingId, cancellationToken));
            return dto;
        }
    }
}
