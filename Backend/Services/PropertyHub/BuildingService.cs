using System.Text.RegularExpressions;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services.PropertyHub
{
    public interface IBuildingService
    {
        Task<IReadOnlyList<BuildingDto>> SearchAsync(string? query, CancellationToken cancellationToken = default);
        /// <summary>Null when the building does not exist.</summary>
        Task<BuildingWithUnitsDto?> GetAsync(int id, CancellationToken cancellationToken = default);
        /// <exception cref="ArgumentException">The input is invalid.</exception>
        Task<BuildingDto> CreateAsync(BuildingInputDto input, CancellationToken cancellationToken = default);
        /// <summary>Null when the building does not exist.</summary>
        /// <exception cref="ArgumentException">The input is invalid.</exception>
        /// <exception cref="ChangedMeanwhileException">The record does not have the expected UpdatedAt.</exception>
        Task<BuildingDto?> UpdateAsync(int id, BuildingInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt = default,
            CancellationToken cancellationToken = default);
    }

    public class BuildingService(AppDbContext context, TimeProvider? clock = null) : IBuildingService
    {
        private const string DuplicateMessage = "Another building already has this street address.";

        private readonly TimeProvider _clock = clock ?? TimeProvider.System;

        public async Task<IReadOnlyList<BuildingDto>> SearchAsync(string? query, CancellationToken cancellationToken = default)
        {
            var buildings = await context.Buildings
                .AsNoTracking()
                .Select(b => new { Building = b, UnitCount = b.Units.Count })
                .ToListAsync(cancellationToken);

            // There are few buildings, so they are compared here, with the spelling rules used for addresses.
            return buildings
                .Where(b => Matches(b.Building, query))
                .OrderBy(b => b.Building.Name ?? b.Building.StreetAddress, StringComparer.OrdinalIgnoreCase)
                .ThenBy(b => b.Building.Id)
                .Select(b => ToDto(b.Building, b.UnitCount))
                .ToList();
        }

        public async Task<BuildingWithUnitsDto?> GetAsync(int id, CancellationToken cancellationToken = default)
        {
            var building = await context.Buildings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id, cancellationToken);
            if (building == null) return null;

            var units = await context.PropertyDetails
                .AsNoTracking()
                .Where(d => d.BuildingId == id)
                .Select(d => new BuildingUnitDto
                {
                    PropertyId = d.PropertyId,
                    PropertyAddress = d.Property!.Address,
                    IsActive = d.Property.IsActive,
                    UnitNumber = d.UnitNumber,
                    UnitType = d.UnitType,
                })
                .ToListAsync(cancellationToken);
            var active = await PropertyHubStore.ActiveTenanciesAsync(
                context.Tenancies.Where(t => context.PropertyDetails.Any(d => d.PropertyId == t.PropertyId && d.BuildingId == id)), cancellationToken);
            foreach (var unit in units) unit.ActiveTenancies = active[unit.PropertyId].ToList();

            var dto = new BuildingWithUnitsDto
            {
                // 2A before 10A.
                Units = units
                    .OrderBy(u => LeadingNumber(u.UnitNumber ?? u.PropertyAddress))
                    .ThenBy(u => u.UnitNumber ?? u.PropertyAddress, StringComparer.OrdinalIgnoreCase)
                    .ThenBy(u => u.PropertyId)
                    .ToList(),
            };
            return Fill(dto, building, units.Count);
        }

        public async Task<BuildingDto> CreateAsync(BuildingInputDto input, CancellationToken cancellationToken = default)
        {
            var building = new Building();
            context.Buildings.Add(building);
            await ApplyAndSaveAsync(building, input, default, cancellationToken);
            return ToDto(building, 0);
        }

        public async Task<BuildingDto?> UpdateAsync(int id, BuildingInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt = default,
            CancellationToken cancellationToken = default)
        {
            var building = await context.Buildings.FirstOrDefaultAsync(b => b.Id == id, cancellationToken);
            if (building == null) return null;
            await ApplyAndSaveAsync(building, input, expectedUpdatedAt, cancellationToken);
            return ToDto(building, await context.PropertyDetails.CountAsync(d => d.BuildingId == id, cancellationToken));
        }

        private async Task ApplyAndSaveAsync(
            Building building, BuildingInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt, CancellationToken cancellationToken)
        {
            building.Name = PropertyHubStore.Text(input.Name, building.Name);
            building.StreetAddress = PropertyHubStore.Text(input.StreetAddress, building.StreetAddress) ?? string.Empty;
            building.Suburb = PropertyHubStore.Text(input.Suburb, building.Suburb);
            building.Postcode = PropertyHubStore.Text(input.Postcode, building.Postcode);
            building.BodyCorporateNumber = PropertyHubStore.Text(input.BodyCorporateNumber, building.BodyCorporateNumber);
            building.ManagerName = PropertyHubStore.Text(input.ManagerName, building.ManagerName);
            building.ManagerPhone = PropertyHubStore.Text(input.ManagerPhone, building.ManagerPhone);
            building.ManagerEmail = PropertyHubStore.Text(input.ManagerEmail, building.ManagerEmail);
            building.ColdWater = PropertyHubStore.Text(input.ColdWater, building.ColdWater);
            building.HotWater = PropertyHubStore.Text(input.HotWater, building.HotWater);
            building.Power = PropertyHubStore.Text(input.Power, building.Power);
            building.Internet = PropertyHubStore.Text(input.Internet, building.Internet);
            building.PaymentReferenceCode = PropertyHubStore.Text(input.PaymentReferenceCode, building.PaymentReferenceCode);
            building.AccessNotes = PropertyHubStore.Text(input.AccessNotes, building.AccessNotes);
            building.Notes = PropertyHubStore.Text(input.Notes, building.Notes);
            building.Source = PropertyHubStore.Text(input.Source, building.Source);
            building.VerifiedOn = input.VerifiedOn.Or(building.VerifiedOn);
            building.NotApplicable = PropertyHubStore.Text(input.NotApplicable, building.NotApplicable);

            var isDuplicate = await context.Buildings.AnyAsync(
                b => b.Id != building.Id && b.StreetAddressKey == building.StreetAddressKey, cancellationToken);
            await PropertyHubStore.SaveAsync(context, building, _clock, DuplicateMessage,
                _ => isDuplicate ? DuplicateMessage : null, expectedUpdatedAt, cancellationToken);
        }

        private static bool Matches(Building building, string? query)
        {
            if (string.IsNullOrWhiteSpace(query)) return true;
            var text = string.Join(' ', building.Name, building.StreetAddress, building.Suburb, building.Postcode,
                building.BodyCorporateNumber, building.PaymentReferenceCode);
            if (text.Contains(query.Trim(), StringComparison.OrdinalIgnoreCase)) return true;

            var normalized = TenantContactImportService.NormalizeAddress(text);
            var words = TenantContactImportService.NormalizeAddress(query).Split(' ', StringSplitOptions.RemoveEmptyEntries);
            return words.Length > 0 && words.All(word => normalized.Contains(word, StringComparison.Ordinal));
        }

        private static int LeadingNumber(string text) =>
            int.TryParse(Regex.Match(text, @"^\s*(\d+)").Groups[1].Value, out var number) ? number : int.MaxValue;

        internal static BuildingDto ToDto(Building building, int unitCount) => Fill(new BuildingDto(), building, unitCount);

        private static TDto Fill<TDto>(TDto dto, Building building, int unitCount) where TDto : BuildingDto
        {
            dto.Id = building.Id;
            dto.Name = building.Name;
            dto.StreetAddress = building.StreetAddress;
            dto.Suburb = building.Suburb;
            dto.Postcode = building.Postcode;
            dto.BodyCorporateNumber = building.BodyCorporateNumber;
            dto.ManagerName = building.ManagerName;
            dto.ManagerPhone = building.ManagerPhone;
            dto.ManagerEmail = building.ManagerEmail;
            dto.ColdWater = building.ColdWater;
            dto.HotWater = building.HotWater;
            dto.Power = building.Power;
            dto.Internet = building.Internet;
            dto.PaymentReferenceCode = building.PaymentReferenceCode;
            dto.AccessNotes = building.AccessNotes;
            dto.Notes = building.Notes;
            dto.Source = building.Source;
            dto.VerifiedOn = building.VerifiedOn;
            dto.NotApplicable = building.NotApplicable;
            dto.UpdatedAt = building.UpdatedAt;
            dto.UnitCount = unitCount;
            return dto;
        }
    }
}
