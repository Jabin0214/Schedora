using System.Globalization;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services
{
    public interface IDueInspectionService
    {
        Task<IReadOnlyList<DueInspectionDto>> GetDueInspectionsAsync(int withinDays, CancellationToken cancellationToken = default);
    }

    /// <summary>
    /// Lists active properties whose next routine inspection is overdue or close, by their
    /// 3- or 6-month cycle, and that have no routine or move-in task yet.
    /// </summary>
    public class DueInspectionService : IDueInspectionService
    {
        private readonly AppDbContext _context;
        private readonly TimeProvider _clock;

        public DueInspectionService(AppDbContext context, TimeProvider? clock = null)
        {
            _context = context;
            _clock = clock ?? TimeProvider.System;
        }

        public async Task<IReadOnlyList<DueInspectionDto>> GetDueInspectionsAsync(
            int withinDays,
            CancellationToken cancellationToken = default)
        {
            var properties = await _context.Properties
                .AsNoTracking()
                .Where(p => p.IsActive)
                .Where(p => !_context.InspectionTasks.Any(t => t.PropertyId == p.Id
                    && (t.Type == InspectionType.Routine || t.Type == InspectionType.MoveIn)))
                .Select(p => new { p.Id, p.Address, p.BillingPolicy })
                .ToListAsync(cancellationToken);

            var latest = (await _context.InspectionRecords
                .GroupBy(r => new { r.PropertyId, r.Type })
                .Select(g => new { g.Key.PropertyId, g.Key.Type, Date = g.Max(r => r.ExecutionDate) })
                .ToListAsync(cancellationToken))
                .ToLookup(r => r.PropertyId);

            var today = ToNzDate(_clock.GetUtcNow());
            var result = new List<DueInspectionDto>();
            foreach (var property in properties)
            {
                DateOnly? Latest(params InspectionType[] types) => latest[property.Id]
                    .Where(r => types.Contains(r.Type))
                    .Select(r => (DateOnly?)ToNzDate(r.Date))
                    .Max();

                // A move-in inspection records the condition of the whole property, so it starts the cycle too.
                var last = Latest(InspectionType.Routine, InspectionType.MoveIn);
                var movedOut = Latest(InspectionType.MoveOut);
                var cycleMonths = property.BillingPolicy == BillingPolicy.SixMonthFree ? 6 : 3;
                var due = last?.AddMonths(cycleMonths);
                var daysUntilDue = due?.DayNumber - today.DayNumber;
                if (daysUntilDue > withinDays) continue;

                result.Add(new DueInspectionDto
                {
                    PropertyId = property.Id,
                    Address = property.Address,
                    CycleMonths = cycleMonths,
                    LastInspectionDate = Format(last),
                    DueDate = Format(due),
                    DaysUntilDue = daysUntilDue,
                    MovedOutDate = movedOut.HasValue && (last == null || movedOut > last) ? Format(movedOut) : null
                });
            }

            return result
                .OrderBy(d => d.DaysUntilDue ?? int.MaxValue)
                .ThenBy(d => d.Address, StringComparer.OrdinalIgnoreCase)
                .ToList();
        }

        private static DateOnly ToNzDate(DateTimeOffset value) =>
            DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(value, AiTaskDraftService.NzTimeZone).DateTime);

        private static string? Format(DateOnly? date) => date?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }
}
