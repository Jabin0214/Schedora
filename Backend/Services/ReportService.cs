using Microsoft.EntityFrameworkCore;
using InspectionApi.Data;
using InspectionApi.Models.DTOs;

namespace InspectionApi.Services
{
    public class ReportService : IReportService
    {
        private readonly AppDbContext _context;
        private readonly ILogger<ReportService> _logger;

        public ReportService(AppDbContext context, ILogger<ReportService> logger)
        {
            _context = context;
            _logger = logger;
        }

        public async Task<PayrollReportDto> GetPayrollReportAsync(DateTime startDate, DateTime endDate)
        {
            (startDate, endDate) = ToUtcPeriod(startDate, endDate);
            var inspectionRecords = await _context.InspectionRecords
                .Include(r => r.Property)
                .Where(r => r.ExecutionDate >= startDate && r.ExecutionDate <= endDate && r.IsCharged)
                .OrderBy(r => r.ExecutionDate)
                .Select(r => new InspectionRecordDto
                {
                    Id = r.Id,
                    ExecutionDate = r.ExecutionDate.ToString("O"),
                    PropertyAddress = r.Property != null ? r.Property.Address : null,
                    Type = (int)r.Type,
                    IsCharged = r.IsCharged,
                    WorkUnits = r.WorkUnits,
                    ParkingFee = r.ParkingFee
                })
                .ToListAsync();

            return new PayrollReportDto
            {
                Period = new ReportPeriodDto
                {
                    StartDate = startDate.ToString("O"),
                    EndDate = endDate.ToString("O"),
                    Days = (endDate - startDate).Days + 1
                },
                Summary = new ReportSummaryDto
                {
                    TotalInspections = inspectionRecords.Count
                },
                Inspections = inspectionRecords
            };
        }

        public async Task<PayrollReportDto> GetTwoWeeksReportAsync()
        {
            var today = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, AiTaskDraftService.NzTimeZone).Date;
            return await GetPayrollReportAsync(today.AddDays(-13), today);
        }

        /// <summary>
        /// Npgsql only accepts UTC. A value without an offset is New Zealand time, and an end date
        /// without a time includes that whole day.
        /// </summary>
        public static (DateTime Start, DateTime End) ToUtcPeriod(DateTime startDate, DateTime endDate)
        {
            if (endDate.Kind == DateTimeKind.Unspecified && endDate.TimeOfDay == TimeSpan.Zero)
                endDate = endDate.AddDays(1).AddTicks(-1);
            return (ToUtc(startDate), ToUtc(endDate));
        }

        private static DateTime ToUtc(DateTime value) => value.Kind == DateTimeKind.Unspecified
            ? TimeZoneInfo.ConvertTimeToUtc(value, AiTaskDraftService.NzTimeZone)
            : value.ToUniversalTime();
    }
}
