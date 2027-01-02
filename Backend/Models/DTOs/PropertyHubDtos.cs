namespace InspectionApi.Models.DTOs
{
    // Dates are yyyy-MM-dd and enums are their English names. Lengths and ranges are declared once, on
    // the entities: apply an input to the entity, then validate the entity.

    public class BuildingDto
    {
        public int Id { get; set; }
        public string? Name { get; set; }
        public string StreetAddress { get; set; } = string.Empty;
        public string? Suburb { get; set; }
        public string? Postcode { get; set; }
        public string? BodyCorporateNumber { get; set; }
        public string? ManagerName { get; set; }
        public string? ManagerPhone { get; set; }
        public string? ManagerEmail { get; set; }
        public string? ColdWater { get; set; }
        public string? HotWater { get; set; }
        public string? Power { get; set; }
        public string? Internet { get; set; }
        public string? PaymentReferenceCode { get; set; }
        public string? AccessNotes { get; set; }
        public string? Notes { get; set; }
        public string? Source { get; set; }
        public DateOnly? VerifiedOn { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
        public int UnitCount { get; set; }
    }

    public class BuildingWithUnitsDto : BuildingDto
    {
        public List<BuildingUnitDto> Units { get; set; } = new();
    }

    public class BuildingUnitDto
    {
        public int PropertyId { get; set; }
        public string PropertyAddress { get; set; } = string.Empty;
        public bool IsActive { get; set; }
        public string? UnitNumber { get; set; }
        public UnitType UnitType { get; set; }
        public List<ActiveTenancyDto> ActiveTenancies { get; set; } = new();
    }

    /// <summary>What lists show of an active tenancy.</summary>
    public class ActiveTenancyDto
    {
        public string? SubUnit { get; set; }
        public string? TenantNames { get; set; }
        public DateOnly? EndDate { get; set; }
    }

    public interface IPropertyHubInput
    {
        Optional<string?> Source { get; }
        Optional<DateOnly?> VerifiedOn { get; }
    }

    /// <summary>For both creating and updating. StreetAddress is required when creating.</summary>
    public class BuildingInputDto : IPropertyHubInput
    {
        public Optional<string?> Name { get; set; }
        public Optional<string?> StreetAddress { get; set; }
        public Optional<string?> Suburb { get; set; }
        public Optional<string?> Postcode { get; set; }
        public Optional<string?> BodyCorporateNumber { get; set; }
        public Optional<string?> ManagerName { get; set; }
        public Optional<string?> ManagerPhone { get; set; }
        public Optional<string?> ManagerEmail { get; set; }
        public Optional<string?> ColdWater { get; set; }
        public Optional<string?> HotWater { get; set; }
        public Optional<string?> Power { get; set; }
        public Optional<string?> Internet { get; set; }
        public Optional<string?> PaymentReferenceCode { get; set; }
        public Optional<string?> AccessNotes { get; set; }
        public Optional<string?> Notes { get; set; }
        public Optional<string?> Source { get; set; }
        public Optional<DateOnly?> VerifiedOn { get; set; }
    }

    /// <summary>A PUT can name the updatedAt the change is based on, null for room details not recorded yet.</summary>
    public class BuildingUpdateDto : BuildingInputDto
    {
        public Optional<DateTimeOffset?> ExpectedUpdatedAt { get; set; }
    }

    /// <summary>UpdatedAt is null when nothing has been recorded for the property yet.</summary>
    public class PropertyDetailsDto
    {
        public int PropertyId { get; set; }
        public int? BuildingId { get; set; }
        public string? UnitNumber { get; set; }
        public UnitType UnitType { get; set; }
        public string? DwellingType { get; set; }
        public int? Bedrooms { get; set; }
        public int? MaxPersons { get; set; }
        public string? DoorKeys { get; set; }
        public string? AccessTag { get; set; }
        public string? Letterbox { get; set; }
        public string? Carpark { get; set; }
        public string? CarparkRemote { get; set; }
        public string? Chattels { get; set; }
        public string? UtilityOverrides { get; set; }
        public string? PaymentReference { get; set; }
        public string? Source { get; set; }
        public DateOnly? VerifiedOn { get; set; }
        public DateTimeOffset? UpdatedAt { get; set; }
        public BuildingDto? Building { get; set; }
    }

    public class PropertyDetailsInputDto : IPropertyHubInput
    {
        public Optional<int?> BuildingId { get; set; }
        public Optional<string?> UnitNumber { get; set; }
        public Optional<UnitType> UnitType { get; set; }
        public Optional<string?> DwellingType { get; set; }
        public Optional<int?> Bedrooms { get; set; }
        public Optional<int?> MaxPersons { get; set; }
        public Optional<string?> DoorKeys { get; set; }
        public Optional<string?> AccessTag { get; set; }
        public Optional<string?> Letterbox { get; set; }
        public Optional<string?> Carpark { get; set; }
        public Optional<string?> CarparkRemote { get; set; }
        public Optional<string?> Chattels { get; set; }
        public Optional<string?> UtilityOverrides { get; set; }
        public Optional<string?> PaymentReference { get; set; }
        public Optional<string?> Source { get; set; }
        public Optional<DateOnly?> VerifiedOn { get; set; }
    }

    public class PropertyDetailsUpdateDto : PropertyDetailsInputDto
    {
        public Optional<DateTimeOffset?> ExpectedUpdatedAt { get; set; }
    }

    public class TenancyDto
    {
        public int Id { get; set; }
        public int PropertyId { get; set; }
        public string? SubUnit { get; set; }
        public string? TenantNames { get; set; }
        public DateOnly? StartDate { get; set; }
        public DateOnly? EndDate { get; set; }
        public int? Weeks { get; set; }
        public decimal? WeeklyRent { get; set; }
        public decimal? Bond { get; set; }
        public decimal? RentInAdvance { get; set; }
        public TenancyStatus Status { get; set; }
        public RenewalStatus RenewalStatus { get; set; }
        public string? DocumentPath { get; set; }
        public string? Notes { get; set; }
        public string? Source { get; set; }
        public DateOnly? VerifiedOn { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
    }

    /// <summary>For both creating and updating.</summary>
    public class TenancyInputDto : IPropertyHubInput
    {
        public Optional<string?> SubUnit { get; set; }
        public Optional<string?> TenantNames { get; set; }
        public Optional<DateOnly?> StartDate { get; set; }
        public Optional<DateOnly?> EndDate { get; set; }
        public Optional<int?> Weeks { get; set; }
        public Optional<decimal?> WeeklyRent { get; set; }
        public Optional<decimal?> Bond { get; set; }
        public Optional<decimal?> RentInAdvance { get; set; }
        public Optional<TenancyStatus> Status { get; set; }
        public Optional<RenewalStatus> RenewalStatus { get; set; }
        public Optional<string?> DocumentPath { get; set; }
        public Optional<string?> Notes { get; set; }
        public Optional<string?> Source { get; set; }
        public Optional<DateOnly?> VerifiedOn { get; set; }
    }

    public class TenancyUpdateDto : TenancyInputDto
    {
        public Optional<DateTimeOffset?> ExpectedUpdatedAt { get; set; }
    }

    public class ExpiringTenancyDto : TenancyDto
    {
        public string PropertyAddress { get; set; } = string.Empty;
        /// <summary>Days from today in New Zealand until EndDate; negative once it has passed.</summary>
        public int DaysLeft { get; set; }
        /// <summary>Start of the active tenancy that follows this one, when it is recorded already.</summary>
        public DateOnly? NextTenancyStart { get; set; }
    }
}
