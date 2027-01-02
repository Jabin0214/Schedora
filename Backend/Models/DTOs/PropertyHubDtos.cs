using System.Text.Json.Serialization;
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
        /// <summary>Names of fields that are empty on purpose, separated by commas.</summary>
        public string? NotApplicable { get; set; }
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
        public Optional<string?> NotApplicable { get; set; }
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
        /// <summary>Names of fields that are empty on purpose, separated by commas.</summary>
        public string? NotApplicable { get; set; }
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
        public Optional<string?> NotApplicable { get; set; }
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
        public bool? IsPeriodic { get; set; }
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
        /// <summary>Names of fields that are empty on purpose, separated by commas.</summary>
        public string? NotApplicable { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
    }

    /// <summary>For both creating and updating.</summary>
    public class TenancyInputDto : IPropertyHubInput
    {
        public Optional<string?> SubUnit { get; set; }
        public Optional<string?> TenantNames { get; set; }
        public Optional<DateOnly?> StartDate { get; set; }
        public Optional<DateOnly?> EndDate { get; set; }
        public Optional<bool?> IsPeriodic { get; set; }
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
        public Optional<string?> NotApplicable { get; set; }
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

    public class RecordFilter
    {
        /// <summary>Words that all have to be in the title, the text or the category.</summary>
        public string? Query { get; set; }
        public RecordCategory? Category { get; set; }
        /// <summary>Only records of the building itself.</summary>
        public int? BuildingId { get; set; }
        /// <summary>Records of the property, of its tenancies and of its building.</summary>
        public int? PropertyId { get; set; }
        public int? TenancyId { get; set; }
        /// <summary>Only records that belong to no building, property or tenancy.</summary>
        public bool CompanyWide { get; set; }
        public bool IncludeArchived { get; set; }
    }

    public class RecordSummaryDto
    {
        public int Id { get; set; }
        public int? BuildingId { get; set; }
        public int? PropertyId { get; set; }
        public int? TenancyId { get; set; }
        /// <summary>The name or address of the building or property; null for the whole company.</summary>
        public string? BelongsTo { get; set; }
        public RecordCategory? Category { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Snippet { get; set; } = string.Empty;
        public DateOnly? VerifiedOn { get; set; }
        public bool IsArchived { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
    }

    public class RecordDto
    {
        public int Id { get; set; }
        public int? BuildingId { get; set; }
        public int? PropertyId { get; set; }
        public int? TenancyId { get; set; }
        public RecordCategory? Category { get; set; }
        public string Title { get; set; } = string.Empty;
        /// <summary>Markdown.</summary>
        public string Body { get; set; } = string.Empty;
        public string? Source { get; set; }
        public string? SourceKey { get; set; }
        public DateOnly? VerifiedOn { get; set; }
        public bool IsArchived { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
    }

    /// <summary>For both creating and updating. Title and Body are required when creating.</summary>
    public class RecordInputDto : IPropertyHubInput
    {
        public Optional<int?> BuildingId { get; set; }
        public Optional<int?> PropertyId { get; set; }
        public Optional<int?> TenancyId { get; set; }
        public Optional<RecordCategory?> Category { get; set; }
        public Optional<string?> Title { get; set; }
        public Optional<string?> Body { get; set; }
        public Optional<string?> Source { get; set; }
        /// <summary>When empty, the record gets a key of its own.</summary>
        public Optional<string?> SourceKey { get; set; }
        public Optional<DateOnly?> VerifiedOn { get; set; }
        public Optional<bool> IsArchived { get; set; }
    }

    public class RecordUpdateDto : RecordInputDto
    {
        public Optional<DateTimeOffset?> ExpectedUpdatedAt { get; set; }
    }

    public class DocumentFilter
    {
        /// <summary>Words that all have to be in the title or the path.</summary>
        public string? Query { get; set; }
        public DocumentKind? Kind { get; set; }
        /// <summary>Only documents of the building itself.</summary>
        public int? BuildingId { get; set; }
        /// <summary>Documents of the property, of its tenancies and of its building.</summary>
        public int? PropertyId { get; set; }
        public int? TenancyId { get; set; }
        public bool IncludeArchived { get; set; }
    }

    /// <summary>Where a file is kept. The file itself is not in Schedora.</summary>
    public class DocumentDto
    {
        public int Id { get; set; }
        public int? BuildingId { get; set; }
        public int? PropertyId { get; set; }
        public int? TenancyId { get; set; }
        /// <summary>The name or address of the building or property.</summary>
        public string? BelongsTo { get; set; }
        public DocumentKind Kind { get; set; }
        public string Title { get; set; } = string.Empty;
        public string FilePath { get; set; } = string.Empty;
        public DateOnly? DocumentDate { get; set; }
        public string? Source { get; set; }
        public DateOnly? VerifiedOn { get; set; }
        public bool IsArchived { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
    }

    /// <summary>An entry of an import, next to its path and what it belongs to.</summary>
    public class DocumentInputDto : IPropertyHubInput
    {
        public Optional<DocumentKind> Kind { get; set; }
        public Optional<string?> Title { get; set; }
        public Optional<DateOnly?> DocumentDate { get; set; }
        public Optional<string?> Source { get; set; }
        public Optional<DateOnly?> VerifiedOn { get; set; }
        public Optional<bool> IsArchived { get; set; }
    }

    public class DocumentUpdateDto : DocumentInputDto
    {
        public Optional<string?> FilePath { get; set; }
        public Optional<DateTimeOffset?> ExpectedUpdatedAt { get; set; }
    }

    [JsonConverter(typeof(EnumNameConverter<MissingInfoKind>))]
    public enum MissingInfoKind { Building, Property, Tenancy }

    /// <summary>A record of a managed property with important fields that are empty.</summary>
    public class MissingInfoDto
    {
        public MissingInfoKind Kind { get; set; }
        /// <summary>Of the building, property or tenancy, by kind.</summary>
        public int Id { get; set; }
        /// <summary>Null for a building.</summary>
        public int? PropertyId { get; set; }
        /// <summary>The address, or the name of the building.</summary>
        public string Title { get; set; } = string.Empty;
        /// <summary>For a tenancy: the part of the property, the tenants and the start date.</summary>
        public string? Detail { get; set; }
        public List<string> Missing { get; set; } = new();
        /// <summary>Empty too, but marked as not applicable.</summary>
        public List<string> NotApplicable { get; set; } = new();
        /// <summary>Null for a property without any room details.</summary>
        public DateTimeOffset? UpdatedAt { get; set; }
    }
}
