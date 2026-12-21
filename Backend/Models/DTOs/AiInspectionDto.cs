using System.ComponentModel.DataAnnotations;

namespace InspectionApi.Models.DTOs
{
    public class AiInspectionPolishRequestDto : IValidatableObject
    {
        [StringLength(200)]
        public string? Address { get; set; }

        [StringLength(50)]
        public string? InspectionType { get; set; }

        [StringLength(1200)]
        public string Notes { get; set; } = string.Empty;

        [StringLength(1200)]
        public string? TenantNotes { get; set; }

        [StringLength(1200)]
        public string? LandlordNotes { get; set; }

        public bool HasAudienceNotes => TenantNotes != null || LandlordNotes != null;

        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if ((Notes?.Trim().Length ?? 0) < 2 &&
                (TenantNotes?.Trim().Length ?? 0) < 2 &&
                (LandlordNotes?.Trim().Length ?? 0) < 2)
            {
                yield return new ValidationResult("Enter inspection, tenant, or landlord notes.", new[] { nameof(Notes) });
            }
        }

        public bool IsBillable { get; set; }

        [StringLength(20)]
        public string? OutputMode { get; set; }
    }

    public class AiInspectionPolishResponseDto
    {
        public string EnglishGeneralText { get; set; } = string.Empty;
        public string EnglishTenantText { get; set; } = string.Empty;
        public string EnglishLandlordText { get; set; } = string.Empty;
        public string ChineseReferenceText { get; set; } = string.Empty;
        public string Summary { get; set; } = string.Empty;
    }
}
