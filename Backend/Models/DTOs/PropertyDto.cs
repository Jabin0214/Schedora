using System.ComponentModel.DataAnnotations;

namespace InspectionApi.Models.DTOs
{
    public class PropertyDto
    {
        public string? OwnerName { get; set; }
        public bool IsActive { get; set; } = true;
        public int Id { get; set; }
        public string Address { get; set; } = string.Empty;
        public string? PropertyCondition { get; set; }
        public string BillingPolicy { get; set; } = string.Empty;
        public string? LastInspectionDate { get; set; }
        public string? LastInspectionType { get; set; }
        public bool LastInspectionWasCharged { get; set; }
        public int TenantContactCount { get; set; }
        public string? TenantContactSummary { get; set; }
        /// <summary>yyyy-MM-dd, the end dates of all active tenancies, earliest first. Only filled in the property list.</summary>
        public List<string> LeaseEnds { get; set; } = new();
        /// <summary>The same tenancies with whose they are, and those without an end date last. Only filled in the property list.</summary>
        public List<ActiveTenancyDto> ActiveTenancies { get; set; } = new();
        /// <summary>Only filled in the property list.</summary>
        public string? BuildingName { get; set; }
        /// <summary>The earliest scheduled visit that is still open. Only filled in the property list.</summary>
        public string? NextInspectionAt { get; set; }
    }

    public class PropertyCreateDto
    {
        [StringLength(300)]
        public string? OwnerName { get; set; }
        public bool IsActive { get; set; } = true;
        [Required]
        [StringLength(200, MinimumLength = 2)]
        public string Address { get; set; } = string.Empty;

        public string? PropertyCondition { get; set; }

        [Required]
        [StringLength(50)]
        public string BillingPolicy { get; set; } = string.Empty;
    }

    public class PropertyUpdateDto
    {
        [StringLength(300)]
        public string? OwnerName { get; set; }
        public bool? IsActive { get; set; }
        [Required]
        [StringLength(200, MinimumLength = 2)]
        public string Address { get; set; } = string.Empty;

        public string? PropertyCondition { get; set; }

        [Required]
        [StringLength(50)]
        public string BillingPolicy { get; set; } = string.Empty;
    }
}
