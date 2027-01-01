using System.ComponentModel.DataAnnotations;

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
}
