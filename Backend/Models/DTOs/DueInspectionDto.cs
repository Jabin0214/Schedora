namespace InspectionApi.Models.DTOs
{
    public class DueInspectionDto
    {
        public int PropertyId { get; set; }
        public string Address { get; set; } = string.Empty;
        public int CycleMonths { get; set; }

        /// <summary>NZ date (yyyy-MM-dd) of the routine or move-in inspection the cycle counts from.</summary>
        public string? LastInspectionDate { get; set; }

        /// <summary>NZ date (yyyy-MM-dd), or null when there is no inspection to count from.</summary>
        public string? DueDate { get; set; }

        /// <summary>Days from today to the due date; negative when overdue.</summary>
        public int? DaysUntilDue { get; set; }

        /// <summary>NZ date (yyyy-MM-dd) of a move-out recorded after the last inspection; the property may be vacant.</summary>
        public string? MovedOutDate { get; set; }
    }
}
