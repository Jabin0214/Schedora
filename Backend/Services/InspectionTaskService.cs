using Microsoft.EntityFrameworkCore;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;

namespace InspectionApi.Services
{
    public class InspectionTaskService : IInspectionTaskService
    {
        private readonly AppDbContext _context;
        private readonly ILogger<InspectionTaskService> _logger;
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly TimeProvider _clock;

        public InspectionTaskService(AppDbContext context, ILogger<InspectionTaskService> logger, IServiceScopeFactory scopeFactory, TimeProvider? clock = null)
        {
            _context = context;
            _logger = logger;
            _scopeFactory = scopeFactory;
            _clock = clock ?? TimeProvider.System;
        }

        // Run Google sync in a fresh DI scope so its scoped DbContext outlives the HTTP request
        private void FireAndForgetSync(InspectionTask task, string action)
        {
            var taskId = task.Id;
            _ = Task.Run(async () =>
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();
                    var sync = scope.ServiceProvider.GetRequiredService<IGoogleSyncService>();
                    await sync.SyncTaskToCalendarAsync(task, action);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Google 同步未预期失败, 任务 ID: {Id}", taskId);
                }
            });
        }

        private static int GetDefaultWorkUnits(InspectionType type) =>
            type is InspectionType.MoveIn or InspectionType.MoveOut ? 2 : 1;

        private async Task EnsureTaskTypeExistsAsync(int typeId, CancellationToken cancellationToken = default)
        {
            var exists = await _context.TaskTypes.AnyAsync(t => t.Id == typeId, cancellationToken);
            if (!exists)
                throw new ArgumentException($"指定的任务类型不存在: {typeId}");
        }

        private static InspectionTaskDto ToDto(InspectionTask t, string billingPolicy) => new()
        {
            Id = t.Id,
            PropertyId = t.PropertyId,
            PropertyAddress = t.Property?.Address,
            ScheduledAt = t.ScheduledAt?.ToString("O"),
            WaitUntil = ApiDate.FormatDay(t.WaitUntil),
            Type = (int)t.Type,
            IsBillable = t.IsBillable,
            Notes = t.Notes,
            BillingPolicy = billingPolicy
        };

        public async Task<IEnumerable<InspectionTaskDto>> GetAllTasksAsync(CancellationToken cancellationToken = default, bool includeInactive = false)
        {
            var tasks = await _context.InspectionTasks
                .Where(t => includeInactive || (t.Property != null && t.Property.IsActive))
                .Include(t => t.Property)
                .OrderByDescending(t => t.ScheduledAt)
                .ToListAsync(cancellationToken);

            return tasks.Select(t => ToDto(t, t.Property?.BillingPolicy.ToString() ?? nameof(BillingPolicy.ThreeMonthToggle)));
        }

        public async Task<IEnumerable<InspectionTaskDto>> GetUntilTodayAsync(CancellationToken cancellationToken = default)
        {
            var nz = AiTaskDraftService.NzTimeZone;
            var tomorrow = TimeZoneInfo.ConvertTime(_clock.GetUtcNow(), nz).Date.AddDays(1);
            var end = new DateTimeOffset(tomorrow, nz.GetUtcOffset(tomorrow)).ToUniversalTime();
            var tasks = await _context.InspectionTasks
                .AsNoTracking()
                .Where(t => t.ScheduledAt < end && t.Property!.IsActive)
                .Include(t => t.Property)
                .OrderBy(t => t.ScheduledAt)
                .ToListAsync(cancellationToken);
            return tasks.Select(t => ToDto(t, t.Property!.BillingPolicy.ToString()));
        }

        public async Task<InspectionTaskDto> CreateTaskAsync(InspectionTaskCreateDto dto)
        {
            var property = await _context.Properties.FindAsync(dto.PropertyId)
                ?? throw new ArgumentException("指定的物业不存在");
            if (!property.IsActive) throw new ArgumentException("该物业已停管，不能创建任务");
            await EnsureTaskTypeExistsAsync(dto.Type);

            var scheduledAt = ApiDate.ParseOptional(dto.ScheduledAt);
            var waitUntil = ApiDate.ParseOptionalDay(dto.WaitUntil);

            var task = new InspectionTask
            {
                PropertyId = dto.PropertyId,
                ScheduledAt = scheduledAt,
                WaitUntil = scheduledAt == null ? waitUntil : null,
                Type = (InspectionType)dto.Type,
                Notes = dto.Notes,
                IsBillable = dto.IsBillable
            };

            _context.InspectionTasks.Add(task);
            await _context.SaveChangesAsync();
            _logger.LogInformation("新增任务成功, ID: {Id}", task.Id);

            task.Property = property;
            FireAndForgetSync(task, "create");
            return ToDto(task, property.BillingPolicy.ToString());
        }

        public async Task<bool> UpdateTaskAsync(int id, InspectionTaskUpdateDto dto)
        {
            var existingTask = await _context.InspectionTasks.Include(t => t.Property).FirstOrDefaultAsync(t => t.Id == id);
            if (existingTask == null) return false;

            if (existingTask.Property == null || existingTask.Property.Id != dto.PropertyId)
            {
                var property = await _context.Properties.FindAsync(dto.PropertyId)
                    ?? throw new ArgumentException("指定的物业不存在");
                if (!property.IsActive) throw new ArgumentException("该物业已停管，不能分配任务");
                existingTask.Property = property;
            }
            await EnsureTaskTypeExistsAsync(dto.Type);

            var scheduledAt = ApiDate.ParseOptional(dto.ScheduledAt);
            var waitUntil = ApiDate.ParseOptionalDay(dto.WaitUntil);

            existingTask.PropertyId = dto.PropertyId;
            existingTask.ScheduledAt = scheduledAt;
            // Setting a time ends the wait.
            if (scheduledAt != null) existingTask.WaitUntil = null;
            else if (dto.WaitUntil != null) existingTask.WaitUntil = waitUntil;
            existingTask.Notes = dto.Notes;
            existingTask.Type = (InspectionType)dto.Type;
            existingTask.IsBillable = dto.IsBillable;

            if (!await TrySaveTaskChangeAsync()) return false;
            _logger.LogInformation("更新任务成功, ID: {Id}", id);
            FireAndForgetSync(existingTask, "update");
            return true;
        }

        public async Task<bool> DeleteTaskAsync(int id)
        {
            var task = await _context.InspectionTasks.FindAsync(id);
            if (task == null) return false;

            _context.InspectionTasks.Remove(task);
            if (!await TrySaveTaskChangeAsync()) return false;
            _logger.LogInformation("删除任务成功, ID: {Id}", id);
            FireAndForgetSync(task, "delete");
            return true;
        }

        /// <summary>False when the task was completed or deleted between reading and saving it.</summary>
        private async Task<bool> TrySaveTaskChangeAsync()
        {
            try
            {
                await _context.SaveChangesAsync();
                return true;
            }
            catch (DbUpdateConcurrencyException)
            {
                return false;
            }
        }

        public async Task CompleteTaskAsync(int id, TaskCompletionDto dto)
        {
            var task = await _context.InspectionTasks
                .FirstOrDefaultAsync(t => t.Id == id)
                ?? throw new ArgumentException($"未找到ID为{id}的任务");

            var executionDate = ApiDate.Parse(dto.ExecutionDate);

            _context.InspectionRecords.Add(new InspectionRecord
            {
                PropertyId = task.PropertyId,
                ExecutionDate = executionDate,
                Type = task.Type,
                IsCharged = task.IsBillable,
                WorkUnits = GetDefaultWorkUnits(task.Type),
                ParkingFee = dto.ParkingFee,
                Notes = string.IsNullOrWhiteSpace(task.Notes) ? null : task.Notes.Trim()
            });

            _context.InspectionTasks.Remove(task);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                // Done was pressed twice; the other request already recorded the inspection.
                throw new ArgumentException($"任务{id}已完成或已删除");
            }
            _logger.LogInformation("完成任务成功, ID: {Id}", id);
        }
    }
}
