using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using InspectionApi.Services;

namespace InspectionApi.Models
{
    public class Property
    {
        public int Id { get; set; }

        [Required(ErrorMessage = "地址不能为空")]
        [StringLength(200, MinimumLength = 5, ErrorMessage = "地址长度必须在5-200个字符之间")]
        public string Address { get; set; } = string.Empty;

        public string? PropertyCondition { get; set; }

        [StringLength(300)]
        public string? OwnerName { get; set; }

        public bool IsActive { get; set; } = true;

        public BillingPolicy BillingPolicy { get; set; } = BillingPolicy.ThreeMonthToggle;

        public ICollection<TenantContact> TenantContacts { get; set; } = new List<TenantContact>();
    }

    public class TenantContact
    {
        public int Id { get; set; }

        public int PropertyId { get; set; }
        public Property? Property { get; set; }

        [Required]
        [StringLength(200)]
        public string SourceAddress { get; set; } = string.Empty;

        [StringLength(80)]
        public string Phone { get; set; } = string.Empty;

        [StringLength(500)]
        public string Email { get; set; } = string.Empty;

        [StringLength(50)]
        public string LeaseDateEnded { get; set; } = string.Empty;

        public DateTimeOffset ImportedAt { get; set; } = DateTimeOffset.UtcNow;

        /// <summary>Has moved out. Kept for reference, so an import neither replaces nor removes it.</summary>
        public bool IsFormer { get; set; }

        /// <summary>Whose contact this is. Null when nobody knows; it is never guessed. See ContactTenants.</summary>
        [StringLength(200)]
        public string? TenantName { get; set; }

        /// <summary>A tenancy of the same property.</summary>
        public int? TenancyId { get; set; }

        /// <summary>A person set the tenant, so an import does not change it.</summary>
        public bool IsTenantChosen { get; set; }
    }

    public enum InspectionType { MoveIn, MoveOut, Routine, Other }

    public class TaskType
    {
        public int Id { get; set; }

        [Required]
        [StringLength(50)]
        public string Name { get; set; } = string.Empty;

        [StringLength(30)]
        public string Color { get; set; } = "default";

        public int DisplayOrder { get; set; }
    }

    public enum BillingPolicy
    {
        SixMonthFree,      // 六个月一次，不收费
        ThreeMonthToggle   // 三个月周期，收费/免费交替
    }

    public class InspectionTask
    {
        public int Id { get; set; }
        public int PropertyId { get; set; }
        public Property? Property { get; set; }

        public DateTimeOffset? ScheduledAt { get; set; }
        public InspectionType Type { get; set; }
        public bool IsBillable { get; set; }

        // NZ day from which a visit can be arranged, e.g. when the tenant is back. Not an
        // appointment: only used while ScheduledAt is empty, and never sent to Google.
        public DateOnly? WaitUntil { get; set; }

        public string? Notes { get; set; }
    }

    public class InspectionRecord
    {
        public int Id { get; set; }
        public int PropertyId { get; set; }
        public Property? Property { get; set; }
        public DateTimeOffset ExecutionDate { get; set; }
        public InspectionType Type { get; set; }
        public bool IsCharged { get; set; }
        public int WorkUnits { get; set; } = 1;
        public decimal? ParkingFee { get; set; }

        // Copied from the task when it is completed, because the task itself is deleted.
        public string? Notes { get; set; }
    }

    // ─── Quick-Templates feature ────────────────────────────────

    public class TemplateInspectionType
    {
        public int Id { get; set; }

        [Required]
        [StringLength(50)]
        public string Name { get; set; } = string.Empty;

        public int DisplayOrder { get; set; }
    }

    public class GeneralTemplate
    {
        public int Id { get; set; }

        public int InspectionTypeId { get; set; }
        public TemplateInspectionType? InspectionType { get; set; }

        [StringLength(2000)]
        public string Text { get; set; } = string.Empty;
    }

    public class SystemSetting
    {
        // Separate from the older "AiInspectionReportPrompt", which stored a copy of the built-in
        // prompt that was never sent to the AI. Reusing it would repeat the whole prompt.
        public const string AiInspectionExtraRequirementsKey = "AiInspectionExtraRequirements";

        [Key]
        [StringLength(100)]
        public string Key { get; set; } = string.Empty;

        public string Value { get; set; } = string.Empty;
    }

    // ─── Property hub: buildings, room details and tenancies (docs/PROPERTY_HUB.md) ───

    /// <summary>A building, the details of a property, a tenancy, a record or a document.</summary>
    public interface IPropertyHubRecord
    {
        /// <summary>Later after every change, so it also tells whether someone else has changed the record.</summary>
        DateTimeOffset UpdatedAt { get; set; }
        string? Source { get; }
        DateOnly? VerifiedOn { get; }
    }

    /// <summary>Belongs to one building, property or tenancy.</summary>
    public interface IPlacedRecord : IPropertyHubRecord
    {
        int? BuildingId { get; set; }
        Building? Building { get; set; }
        int? PropertyId { get; set; }
        int? TenancyId { get; set; }
        Tenancy? Tenancy { get; set; }
    }

    /// <summary>A text of field names separated by commas. These are also the fields that count as missing when empty.</summary>
    public sealed class FieldNamesAttribute(params string[] names) : ValidationAttribute
    {
        public IReadOnlyList<string> Names => names;

        public override bool IsValid(object? value) => Split((string?)value).All(names.Contains);

        public override string FormatErrorMessage(string name) => $"{name} can only name these fields: {string.Join(", ", names)}.";

        public static string[] Split(string? value) =>
            (value ?? string.Empty).Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
    }

    /// <summary>Reads and writes enum names only; numbers are rejected.</summary>
    public sealed class EnumNameConverter<TEnum>() : JsonStringEnumConverter<TEnum>(null, allowIntegerValues: false)
        where TEnum : struct, Enum;

    // The numbers are stored in the database: add new values at the end.
    [JsonConverter(typeof(EnumNameConverter<UnitType>))]
    public enum UnitType { Room = 0, Carpark = 1, Storage = 2 }

    [JsonConverter(typeof(EnumNameConverter<TenancyStatus>))]
    public enum TenancyStatus { Draft = 0, Active = 1, Renewed = 2, Ended = 3 }

    [JsonConverter(typeof(EnumNameConverter<RenewalStatus>))]
    public enum RenewalStatus { NotAsked = 0, Waiting = 1, Renewing = 2, NotRenewing = 3 }

    // Stored by name.
    [JsonConverter(typeof(EnumNameConverter<RecordCategory>))]
    public enum RecordCategory { Rules, Notes, Payment, History, Utilities, Condition, Tenancy, Access }

    // Stored by name.
    [JsonConverter(typeof(EnumNameConverter<DocumentKind>))]
    public enum DocumentKind { Tenancy, Renewal, Bond, Rules, Registration, Report, Letter, Other }

    public class Building : IPropertyHubRecord
    {
        private string _streetAddress = string.Empty;

        public int Id { get; set; }

        [StringLength(200)]
        public string? Name { get; set; }

        [Required]
        [StringLength(200)]
        public string StreetAddress
        {
            get => _streetAddress;
            set
            {
                _streetAddress = value;
                StreetAddressKey = TenantContactImportService.NormalizeAddress(value ?? string.Empty);
            }
        }

        /// <summary>The normalized address, which is unique. Follows StreetAddress by itself.</summary>
        // Longer than the address because normalizing can spell out abbreviations.
        [Required]
        [StringLength(500)]
        public string StreetAddressKey { get; private set; } = string.Empty;

        [StringLength(100)]
        public string? Suburb { get; set; }

        [StringLength(10)]
        public string? Postcode { get; set; }

        [StringLength(50)]
        public string? BodyCorporateNumber { get; set; }

        [StringLength(200)]
        public string? ManagerName { get; set; }

        [StringLength(80)]
        public string? ManagerPhone { get; set; }

        [StringLength(500)]
        public string? ManagerEmail { get; set; }

        public string? ColdWater { get; set; }
        public string? HotWater { get; set; }
        public string? Power { get; set; }
        public string? Internet { get; set; }

        [StringLength(50)]
        public string? PaymentReferenceCode { get; set; }

        public string? AccessNotes { get; set; }
        public string? Notes { get; set; }

        [StringLength(300)]
        public string? Source { get; set; }

        public DateOnly? VerifiedOn { get; set; }

        /// <summary>Important fields that are empty on purpose, separated by commas. They do not count as missing.</summary>
        [StringLength(200)]
        [FieldNames("coldWater", "hotWater", "power", "paymentReferenceCode")]
        public string? NotApplicable { get; set; }

        public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

        public ICollection<PropertyDetails> Units { get; set; } = new List<PropertyDetails>();
    }

    /// <summary>Room information of one property. A property without a row has nothing recorded yet.</summary>
    public class PropertyDetails : IPropertyHubRecord
    {
        public int PropertyId { get; set; }
        public Property? Property { get; set; }

        public int? BuildingId { get; set; }
        public Building? Building { get; set; }

        [StringLength(50)]
        public string? UnitNumber { get; set; }

        public UnitType UnitType { get; set; }

        [StringLength(50)]
        public string? DwellingType { get; set; }

        [Range(0, 1000)]
        public int? Bedrooms { get; set; }

        [Range(0, 1000)]
        public int? MaxPersons { get; set; }

        [StringLength(300)]
        public string? DoorKeys { get; set; }

        [StringLength(300)]
        public string? AccessTag { get; set; }

        [StringLength(300)]
        public string? Letterbox { get; set; }

        [StringLength(300)]
        public string? Carpark { get; set; }

        [StringLength(300)]
        public string? CarparkRemote { get; set; }

        public string? Chattels { get; set; }

        /// <summary>Only what differs from the building.</summary>
        public string? UtilityOverrides { get; set; }

        /// <summary>When empty, pages show the unit number followed by the building's payment reference code.</summary>
        [StringLength(50)]
        public string? PaymentReference { get; set; }

        [StringLength(300)]
        public string? Source { get; set; }

        public DateOnly? VerifiedOn { get; set; }

        /// <summary>Important fields that are empty on purpose, separated by commas. They do not count as missing.</summary>
        [StringLength(200)]
        [FieldNames("buildingId", "doorKeys")]
        public string? NotApplicable { get; set; }

        public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
    }

    /// <summary>
    /// One tenancy agreement. A property can have several active ones at once, when it is let in parts
    /// or while one tenancy follows another. Phone numbers and emails stay in TenantContacts.
    /// </summary>
    public class Tenancy : IPropertyHubRecord
    {
        public int Id { get; set; }

        public int PropertyId { get; set; }
        public Property? Property { get; set; }

        [StringLength(50)]
        public string? SubUnit { get; set; }

        [StringLength(500)]
        public string? TenantNames { get; set; }

        public DateOnly? StartDate { get; set; }
        public DateOnly? EndDate { get; set; }

        /// <summary>Goes on without an end date. Null when nobody has said so.</summary>
        public bool? IsPeriodic { get; set; }

        [Range(0, 10000)]
        public int? Weeks { get; set; }

        [Range(typeof(decimal), "0", "99999999.99", ParseLimitsInInvariantCulture = true)]
        public decimal? WeeklyRent { get; set; }

        [Range(typeof(decimal), "0", "99999999.99", ParseLimitsInInvariantCulture = true)]
        public decimal? Bond { get; set; }

        [Range(typeof(decimal), "0", "99999999.99", ParseLimitsInInvariantCulture = true)]
        public decimal? RentInAdvance { get; set; }

        public TenancyStatus Status { get; set; }
        public RenewalStatus RenewalStatus { get; set; }

        /// <summary>Relative to the folder of agreements, never an absolute path.</summary>
        [StringLength(500)]
        public string? DocumentPath { get; set; }

        public string? Notes { get; set; }

        [StringLength(300)]
        public string? Source { get; set; }

        public DateOnly? VerifiedOn { get; set; }

        /// <summary>Important fields that are empty on purpose, separated by commas. They do not count as missing.</summary>
        [StringLength(200)]
        [FieldNames("tenantNames", "weeklyRent", "bond", "endDate")]
        public string? NotApplicable { get; set; }

        public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
    }

    /// <summary>
    /// A note, rule or explanation in Markdown. It belongs to one building, property or tenancy, or to the
    /// whole company when none is set. Records are archived, not deleted.
    /// </summary>
    public class Record : IPlacedRecord
    {
        public int Id { get; set; }

        public int? BuildingId { get; set; }
        public Building? Building { get; set; }
        public int? PropertyId { get; set; }
        public Property? Property { get; set; }
        public int? TenancyId { get; set; }
        public Tenancy? Tenancy { get; set; }

        public RecordCategory? Category { get; set; }

        [Required]
        [StringLength(200)]
        public string Title { get; set; } = string.Empty;

        [Required]
        public string Body { get; set; } = string.Empty;

        [StringLength(300)]
        public string? Source { get; set; }

        /// <summary>Unique. Recognises the same record when a file is imported again.</summary>
        [StringLength(500)]
        public string? SourceKey { get; set; }

        public DateOnly? VerifiedOn { get; set; }
        public bool IsArchived { get; set; }
        public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
        public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
    }

    /// <summary>
    /// Where a file is kept: an entry of a catalogue, never the file itself or its contents. It belongs to
    /// exactly one building, property or tenancy.
    /// </summary>
    public class Document : IPlacedRecord
    {
        public int Id { get; set; }

        public int? BuildingId { get; set; }
        public Building? Building { get; set; }
        public int? PropertyId { get; set; }
        public Property? Property { get; set; }
        public int? TenancyId { get; set; }
        public Tenancy? Tenancy { get; set; }

        public DocumentKind Kind { get; set; } = DocumentKind.Other;

        [Required]
        [StringLength(300)]
        public string Title { get; set; } = string.Empty;

        /// <summary>Relative to the shared folder. Unique: it recognises the same document in an import.</summary>
        [Required]
        [StringLength(500)]
        public string FilePath { get; set; } = string.Empty;

        /// <summary>
        /// The paths it had before someone changed them, one on each line. A file with an old path is then still
        /// recognised in an import.
        /// </summary>
        public string? FormerPaths { get; set; }

        public DateOnly? DocumentDate { get; set; }

        [StringLength(300)]
        public string? Source { get; set; }

        public DateOnly? VerifiedOn { get; set; }
        public bool IsArchived { get; set; }
        public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
    }
}
