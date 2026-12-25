namespace InspectionApi.Services
{
    public class DailySyncBackgroundService : BackgroundService
    {
        private static readonly TimeSpan CheckInterval = TimeSpan.FromMinutes(1);

        private readonly IServiceScopeFactory _scopeFactory;
        private readonly IConfiguration _config;
        private readonly ILogger<DailySyncBackgroundService> _logger;

        public DailySyncBackgroundService(
            IServiceScopeFactory scopeFactory,
            IConfiguration config,
            ILogger<DailySyncBackgroundService> logger)
        {
            _scopeFactory = scopeFactory;
            _config = config;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _logger.LogInformation("每日同步后台服务已启动");

            while (!stoppingToken.IsCancellationRequested)
            {
                var nextSync = GetNextSync(DateTime.Now, _config.GetValue<int>("Google:DailySyncHour", 8));
                _logger.LogInformation("下次 Google 同步时间：{NextSync:yyyy-MM-dd HH:mm}", nextSync);

                // A timer stands still while the computer sleeps, so one long wait would end hours late.
                while (DateTime.Now < nextSync)
                {
                    var remaining = nextSync - DateTime.Now;
                    if (remaining > TimeSpan.Zero)
                        await Task.Delay(remaining < CheckInterval ? remaining : CheckInterval, stoppingToken);
                }

                await RunSyncAsync();
            }
        }

        public static DateTime GetNextSync(DateTime now, int syncHour)
        {
            var nextSync = now.Date.AddHours(syncHour);
            return now < nextSync ? nextSync : nextSync.AddDays(1);
        }

        private async Task RunSyncAsync()
        {
            _logger.LogInformation("开始每日 Google 全量同步...");
            try
            {
                await using var scope = _scopeFactory.CreateAsyncScope();
                var googleSync = scope.ServiceProvider.GetRequiredService<IGoogleSyncService>();

                await googleSync.SyncAllTasksToCalendarAsync();
                await googleSync.SyncAllTasksToSheetsAsync();

                _logger.LogInformation("每日 Google 全量同步完成");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "每日 Google 同步失败");
            }
        }
    }
}
