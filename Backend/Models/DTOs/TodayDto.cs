namespace InspectionApi.Models.DTOs
{
    /// <summary>A part that could not be loaded is null.</summary>
    public class TodayDto
    {
        /// <summary>Open visits up to the end of today in New Zealand, the earliest first. Those of earlier days are overdue.</summary>
        public List<InspectionTaskDto>? Inspections { get; set; }
        /// <summary>Managed properties whose routine inspection is due, without a task for it.</summary>
        public int? DueInspections { get; set; }
        /// <summary>Active tenancies that end within 35 days or have passed their end date.</summary>
        public List<ExpiringTenancyDto>? EndingTenancies { get; set; }
        /// <summary>Renewed tenancies without one that follows.</summary>
        public List<ExpiringTenancyDto>? UnrecordedRenewals { get; set; }
        /// <summary>The number of records with important fields that are empty.</summary>
        public int? MissingInfo { get; set; }
    }
}
