using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;

namespace InspectionApi.Services
{
    public interface ITodayService
    {
        /// <summary>What needs attention today. A part that fails is null; the others are still there.</summary>
        Task<TodayDto> GetAsync(CancellationToken cancellationToken = default);
    }

    public class TodayService(
        IInspectionTaskService tasks, IDueInspectionService dueInspections, ITenancyService tenancies, IMissingInfoService missingInfo,
        ILogger<TodayService> logger) : ITodayService
    {
        /// <summary>Notice is given at least 21 days before the end, so this covers the coming two weeks of deadlines.</summary>
        private const int EndingWithinDays = 35;

        public async Task<TodayDto> GetAsync(CancellationToken cancellationToken = default)
        {
            // One after the other, because they share one database connection.
            return new TodayDto
            {
                Inspections = await Part("inspections", async () => (await tasks.GetUntilTodayAsync(cancellationToken)).ToList()),
                DueInspections = await Part("due inspections", async () =>
                    (int?)(await dueInspections.GetDueInspectionsAsync(0, cancellationToken)).Count(d => d.DaysUntilDue != null)),
                EndingTenancies = await Part("ending tenancies", async () => (await tenancies.GetExpiringAsync(EndingWithinDays, cancellationToken)).ToList()),
                UnrecordedRenewals = await Part("unrecorded renewals", async () => (await tenancies.GetUnrecordedRenewalsAsync(cancellationToken)).ToList()),
                MissingInfo = await Part("missing information", async () =>
                    (int?)(await missingInfo.GetAsync(cancellationToken)).Count(m => m.Missing.Count > 0)),
            };

            async Task<T?> Part<T>(string name, Func<Task<T>> load)
            {
                try
                {
                    return await load();
                }
                catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
                {
                    logger.LogError(ex, "The {Part} for today could not be loaded", name);
                    return default;
                }
            }
        }
    }
}
