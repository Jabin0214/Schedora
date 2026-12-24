using Google.Apis.Auth.OAuth2;
using Google.Apis.Calendar.v3;
using Google.Apis.Calendar.v3.Data;
using Google.Apis.Services;
using Google.Apis.Sheets.v4;
using Google.Apis.Sheets.v4.Data;
using InspectionApi.Data;
using InspectionApi.Models;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services
{
    public class GoogleSyncService : IGoogleSyncService
    {
        private readonly AppDbContext _context;
        private readonly IConfiguration _config;
        private readonly ILogger<GoogleSyncService> _logger;

        private static readonly string[] CalendarScopes = [CalendarService.Scope.Calendar];
        private static readonly string[] SheetsScopes = [SheetsService.Scope.Spreadsheets];

        private static readonly Dictionary<InspectionType, string> TypeLabels = new()
        {
            { InspectionType.MoveIn,  "入住检查" },
            { InspectionType.MoveOut, "退房检查" },
            { InspectionType.Routine, "例行检查" },
            { InspectionType.Other,   "其他" },
        };

        // Single-task syncs run one at a time, each writing the task's current state, so an
        // earlier edit can never land after a later one.
        private static readonly SemaphoreSlim SyncLock = new(1, 1);
        private static readonly TimeSpan[] DeleteRetryDelays = [TimeSpan.FromSeconds(3), TimeSpan.FromSeconds(15)];

        public GoogleSyncService(AppDbContext context, IConfiguration config, ILogger<GoogleSyncService> logger)
        {
            _context = context;
            _config = config;
            _logger = logger;
        }

        // ── 认证 ──────────────────────────────────────────────────────────────

        private GoogleCredential LoadCredential(string[] scopes)
        {
            // 优先读环境变量里的 JSON 字符串（生产环境用，避免把凭据文件打进部署包）
            var credJson = _config["Google:CredentialsJson"];
            if (!string.IsNullOrWhiteSpace(credJson))
                return GoogleCredential.FromJson(credJson).CreateScoped(scopes);

            var credPath = _config["Google:CredentialsPath"] ?? "google-credentials.json";
            return GoogleCredential.FromFile(credPath).CreateScoped(scopes);
        }

        private CalendarService BuildCalendarService()
        {
            return new CalendarService(new BaseClientService.Initializer
            {
                HttpClientInitializer = LoadCredential(CalendarScopes),
                ApplicationName = "Schedora"
            });
        }

        protected virtual SheetsService BuildSheetsService()
        {
            return new SheetsService(new BaseClientService.Initializer
            {
                HttpClientInitializer = LoadCredential(SheetsScopes),
                ApplicationName = "Schedora"
            });
        }

        // ── Calendar ─────────────────────────────────────────────────────────

        /// <summary>将任务 ID 转换为确定性的 Calendar Event ID（Google 要求小写字母+数字，5-1024字符）</summary>
        private static string ToEventId(int taskId) => $"schedora{taskId:D8}";

        private static readonly TimeZoneInfo NzTimeZone =
            TimeZoneInfo.FindSystemTimeZoneById("Pacific/Auckland");

        private async Task<Dictionary<int, string>> LoadTypeNamesAsync() =>
            await _context.TaskTypes.AsNoTracking().ToDictionaryAsync(t => t.Id, t => t.Name);

        /// <summary>内置类型用中文名称，自定义类型用 Config 页面里的名称。</summary>
        public static string GetTypeLabel(InspectionType type, IReadOnlyDictionary<int, string> typeNames) =>
            TypeLabels.TryGetValue(type, out var label) ? label
            : typeNames.TryGetValue((int)type, out var name) ? name
            : "检查";

        private static Event BuildEvent(InspectionTask task, IReadOnlyDictionary<int, string> typeNames)
        {
            var label = GetTypeLabel(task.Type, typeNames);
            var address = task.Property?.Address ?? $"物业#{task.PropertyId}";
            // DateTimeOffset carries UTC offset directly — no SpecifyKind needed
            var startUtc = (task.ScheduledAt ?? DateTimeOffset.UtcNow).UtcDateTime;
            var startNz = TimeZoneInfo.ConvertTimeFromUtc(startUtc, NzTimeZone);
            var nzOffset = NzTimeZone.GetUtcOffset(startNz);

            return new Event
            {
                Id = ToEventId(task.Id),
                Status = "confirmed", // Restores the event when its time was cleared earlier.
                Summary = $"[{label}] {address}",
                Description = $"类型：{label}\n是否收费：{(task.IsBillable ? "是" : "否")}\n备注：{task.Notes ?? "-"}",
                Start = new EventDateTime { DateTimeDateTimeOffset = new DateTimeOffset(startNz, nzOffset), TimeZone = "Pacific/Auckland" },
                End   = new EventDateTime { DateTimeDateTimeOffset = new DateTimeOffset(startNz.AddMinutes(30), nzOffset), TimeZone = "Pacific/Auckland" },
            };
        }

        public async Task SyncTaskToCalendarAsync(InspectionTask task, string action)
        {
            var calendarId = _config["Google:CalendarId"]!;
            await SyncLock.WaitAsync();
            try
            {
                if (action != "delete")
                {
                    var current = await _context.InspectionTasks
                        .AsNoTracking()
                        .Include(t => t.Property)
                        .FirstOrDefaultAsync(t => t.Id == task.Id);
                    // Completed meanwhile: keep its event. Deleted meanwhile: the delete sync removes it.
                    if (current == null) return;
                    task = current;
                }

                var typeNames = await LoadTypeNamesAsync();
                var service = BuildCalendarService();
                var eventId = ToEventId(task.Id);

                switch (action)
                {
                    case "create":
                        // 若任务无时间则跳过（日历事件必须有时间）
                        if (task.ScheduledAt == null) return;
                        await UpsertEventAsync(service, calendarId, BuildEvent(task, typeNames));
                        _logger.LogInformation("Calendar 创建事件成功, 任务 ID: {Id}", task.Id);
                        break;

                    case "update":
                        if (task.ScheduledAt == null)
                        {
                            // 时间被清空 → 删除日历事件
                            await TryDeleteEventAsync(service, calendarId, eventId);
                        }
                        else
                        {
                            await UpsertEventAsync(service, calendarId, BuildEvent(task, typeNames));
                            _logger.LogInformation("Calendar 更新事件成功, 任务 ID: {Id}", task.Id);
                        }
                        break;

                    case "delete":
                        await TryDeleteEventAsync(service, calendarId, eventId);
                        break;
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Calendar 同步失败, 任务 ID: {Id}, 操作: {Action}", task.Id, action);
            }
            finally
            {
                SyncLock.Release();
            }
        }

        public async Task<int> SyncAllTasksToCalendarAsync()
        {
            var calendarId = _config["Google:CalendarId"]!;
            var taskIds = await _context.InspectionTasks
                .Where(t => t.ScheduledAt != null)
                .Select(t => t.Id)
                .ToListAsync();
            var typeNames = await LoadTypeNamesAsync();

            var service = BuildCalendarService();
            int created = 0, updated = 0, failed = 0;

            foreach (var taskId in taskIds)
            {
                await SyncLock.WaitAsync();
                try
                {
                    // Read each task just before writing it: one deleted or moved while this runs
                    // must not come back, or go back to its old time.
                    var task = await _context.InspectionTasks
                        .AsNoTracking()
                        .Include(t => t.Property)
                        .FirstOrDefaultAsync(t => t.Id == taskId);
                    if (task?.ScheduledAt == null) continue;

                    if (await UpsertEventAsync(service, calendarId, BuildEvent(task, typeNames)))
                        created++;
                    else
                        updated++;
                }
                catch (Exception ex)
                {
                    failed++;
                    _logger.LogError(ex, "全量 Calendar 同步失败, 任务 ID: {Id}", taskId);
                }
                finally
                {
                    SyncLock.Release();
                }
            }

            _logger.LogInformation("Calendar 全量同步完成: 新增 {Created}, 更新 {Updated}, 失败 {Failed}", created, updated, failed);
            return failed;
        }

        /// <summary>更新事件；仅在事件不存在（404）时插入。返回 true 表示新建。</summary>
        private static async Task<bool> UpsertEventAsync(CalendarService service, string calendarId, Event calendarEvent)
        {
            try
            {
                await service.Events.Update(calendarEvent, calendarId, calendarEvent.Id).ExecuteAsync();
                return false;
            }
            catch (Google.GoogleApiException gae)
                when (gae.HttpStatusCode == System.Net.HttpStatusCode.NotFound)
            {
                await service.Events.Insert(calendarEvent, calendarId).ExecuteAsync();
                return true;
            }
        }

        private static async Task TryDeleteEventAsync(CalendarService service, string calendarId, string eventId)
        {
            // The daily sync never removes events, so a delete lost to a network error would
            // leave a cancelled inspection in the calendar. Retry, then let the caller log it.
            for (var attempt = 0; ; attempt++)
            {
                try
                {
                    await service.Events.Delete(calendarId, eventId).ExecuteAsync();
                    return;
                }
                catch (Google.GoogleApiException gae)
                    when (gae.HttpStatusCode is System.Net.HttpStatusCode.NotFound or System.Net.HttpStatusCode.Gone)
                {
                    return; // 事件不存在时忽略
                }
                catch (Exception) when (attempt < DeleteRetryDelays.Length)
                {
                    await Task.Delay(DeleteRetryDelays[attempt]);
                }
            }
        }

        // ── Sheets ───────────────────────────────────────────────────────────

        /// <summary>
        /// 单元格按"用户输入"解析，前导单引号让 Sheets 原样保留文字，
        /// 否则电话号码会丢掉开头的 0，"=" 或 "+" 开头的备注会变成公式。
        /// </summary>
        public static string ToSheetText(string? value) =>
            string.IsNullOrEmpty(value) ? "" : "'" + value;

        /// <summary>用空单元格补齐，使写入范围覆盖表里原有的全部内容。</summary>
        private static void PadToCover(List<IList<object>> rows, IList<IList<object>>? existing)
        {
            if (existing == null || existing.Count == 0) return;
            var width = Math.Max(rows[0].Count, existing.Max(row => row.Count));
            while (rows.Count < existing.Count) rows.Add(new List<object>());
            foreach (var row in rows)
                while (row.Count < width) row.Add("");
        }

        public async Task SyncAllTasksToSheetsAsync()
        {
            var sheetId = _config["Google:SheetId"]!;
            var tasks = await _context.InspectionTasks
                .Include(t => t.Property)
                .OrderBy(t => t.ScheduledAt)
                .ToListAsync();
            var typeNames = await LoadTypeNamesAsync();

            var service = BuildSheetsService();

            var rows = new List<IList<object>>
            {
                new List<object> {"物业地址", "计划时间", "检查类型", "是否收费", "备注"}
            };

            foreach (var task in tasks)
            {
                string timeDisplay = "-";
                if (task.ScheduledAt.HasValue)
                {
                    var nzTime = TimeZoneInfo.ConvertTimeFromUtc(
                        task.ScheduledAt.Value.UtcDateTime,
                        NzTimeZone);
                    timeDisplay = nzTime.ToString("yyyy-MM-dd HH:mm");
                }

                rows.Add(new List<object>
                {
                    ToSheetText(task.Property?.Address ?? $"物业#{task.PropertyId}"),
                    timeDisplay,
                    GetTypeLabel(task.Type, typeNames),
                    task.IsBillable ? "是" : "否",
                    ToSheetText(task.Notes)
                });
            }

            // 一次写入新内容并清掉旧内容。先清空再写入的话，中途断网会留下一张空表。
            var existing = await service.Spreadsheets.Values.Get(sheetId, "工作表1").ExecuteAsync();
            PadToCover(rows, existing.Values);

            var updateRequest = service.Spreadsheets.Values.Update(
                new ValueRange { Values = rows },
                sheetId, "工作表1!A1");
            updateRequest.ValueInputOption =
                SpreadsheetsResource.ValuesResource.UpdateRequest.ValueInputOptionEnum.USERENTERED;
            await updateRequest.ExecuteAsync();

            _logger.LogInformation("Sheets 同步完成，共写入 {Count} 条任务", tasks.Count);
        }
    }
}
