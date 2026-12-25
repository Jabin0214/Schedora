using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

public class InspectionTaskServiceDataSafetyTests
{
    [Fact]
    public async Task InactiveTasksRemainStoredButAreExcludedFromOperationalList()
    {
        await using var context = CreateContext();
        var inactive = new Property { Address = "10 Archived Road", IsActive = false };
        var active = new Property { Address = "20 Current Road" };
        context.Properties.AddRange(inactive, active);
        await context.SaveChangesAsync();
        context.InspectionTasks.AddRange(new InspectionTask { PropertyId = inactive.Id }, new InspectionTask { PropertyId = active.Id });
        await context.SaveChangesAsync();
        var service = CreateService(context);
        Assert.Single(await service.GetAllTasksAsync());
        Assert.Equal(2, (await service.GetAllTasksAsync(includeInactive: true)).Count());
        Assert.Equal(2, await context.InspectionTasks.CountAsync());
    }

    [Fact]
    public async Task DeletingATaskThatAnotherRequestJustRemovedReportsNotFound()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using var context = new AppDbContext(options);
        var property = new Property { Address = "20 Current Road" };
        context.Properties.Add(property);
        await context.SaveChangesAsync();
        var task = new InspectionTask { PropertyId = property.Id };
        context.InspectionTasks.Add(task);
        await context.SaveChangesAsync();

        await using (var other = new AppDbContext(options))
        {
            other.InspectionTasks.Remove(await other.InspectionTasks.SingleAsync());
            await other.SaveChangesAsync();
        }

        Assert.False(await CreateService(context).DeleteTaskAsync(task.Id));
    }

    [Fact]
    public async Task CreatingTaskForInactivePropertyIsRejected()
    {
        await using var context = CreateContext();
        var property = new Property { Address = "10 Archived Road", IsActive = false };
        context.Properties.Add(property);
        context.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine" });
        await context.SaveChangesAsync();
        var error = await Assert.ThrowsAsync<ArgumentException>(() => CreateService(context).CreateTaskAsync(
            new InspectionTaskCreateDto { PropertyId = property.Id, Type = 2 }));
        Assert.Contains("停管", error.Message);
        Assert.Empty(context.InspectionTasks);
    }

    [Fact]
    public async Task CompleteTaskPersistsManualBillingChoiceEvenWhenPolicySuggestsFree()
    {
        await using var context = CreateContext();
        var service = CreateService(context);
        var property = new Property
        {
            Address = "12 Test Street",
            BillingPolicy = BillingPolicy.ThreeMonthToggle
        };
        context.Properties.Add(property);
        context.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 });
        await context.SaveChangesAsync();

        context.InspectionRecords.Add(new InspectionRecord
        {
            PropertyId = property.Id,
            ExecutionDate = DateTimeOffset.Parse("2026-06-01T10:00:00+12:00"),
            Type = InspectionType.Routine,
            IsCharged = true
        });
        var task = new InspectionTask
        {
            PropertyId = property.Id,
            ScheduledAt = DateTimeOffset.Parse("2026-06-10T10:00:00+12:00"),
            Type = InspectionType.Routine,
            IsBillable = true
        };
        context.InspectionTasks.Add(task);
        await context.SaveChangesAsync();

        await service.CompleteTaskAsync(task.Id, new TaskCompletionDto
        {
            ExecutionDate = "2026-06-10T10:00:00+12:00"
        });

        var completedRecord = await context.InspectionRecords
            .Where(r => r.PropertyId == property.Id)
            .OrderByDescending(r => r.ExecutionDate)
            .FirstAsync();
        Assert.True(completedRecord.IsCharged);
        Assert.Empty(await context.InspectionTasks.ToListAsync());
    }

    [Theory]
    [InlineData(InspectionType.MoveIn, 2)]
    [InlineData(InspectionType.MoveOut, 2)]
    [InlineData(InspectionType.Routine, 1)]
    [InlineData(InspectionType.Other, 1)]
    public async Task CompleteTaskSetsWorkUnitsFromInspectionType(InspectionType taskType, int expectedWorkUnits)
    {
        await using var context = CreateContext();
        var service = CreateService(context);
        var property = new Property
        {
            Address = "90 Test Drive",
            BillingPolicy = BillingPolicy.ThreeMonthToggle
        };
        context.Properties.Add(property);
        context.TaskTypes.Add(new TaskType { Id = (int)taskType, Name = taskType.ToString(), Color = "blue", DisplayOrder = 0 });
        await context.SaveChangesAsync();

        var task = new InspectionTask
        {
            PropertyId = property.Id,
            ScheduledAt = DateTimeOffset.Parse("2026-06-10T10:00:00+12:00"),
            Type = taskType,
            IsBillable = true
        };
        context.InspectionTasks.Add(task);
        await context.SaveChangesAsync();

        await service.CompleteTaskAsync(task.Id, new TaskCompletionDto
        {
            ExecutionDate = "2026-06-10T10:00:00+12:00"
        });

        var completedRecord = await context.InspectionRecords.SingleAsync();
        Assert.Equal(expectedWorkUnits, completedRecord.WorkUnits);
    }

    [Theory]
    [InlineData("Kitchen tap drips\nGarden is tidy", "Kitchen tap drips\nGarden is tidy")]
    [InlineData("  \n", null)]
    [InlineData(null, null)]
    public async Task CompleteTaskKeepsNotesOnTheInspectionRecord(string? taskNotes, string? expected)
    {
        await using var context = CreateContext();
        var property = new Property { Address = "91 Test Drive" };
        context.Properties.Add(property);
        await context.SaveChangesAsync();
        var task = new InspectionTask { PropertyId = property.Id, Type = InspectionType.Routine, Notes = taskNotes };
        context.InspectionTasks.Add(task);
        await context.SaveChangesAsync();

        await CreateService(context).CompleteTaskAsync(task.Id, new TaskCompletionDto { ExecutionDate = "2026-06-10T10:00:00+12:00" });

        Assert.Empty(context.InspectionTasks);
        Assert.Equal(expected, (await context.InspectionRecords.SingleAsync()).Notes);
    }

    [Fact]
    public async Task CreateTaskPersistsManualFreeChoiceWhenPolicySuggestsCharged()
    {
        await using var context = CreateContext();
        var service = CreateService(context);
        var property = new Property
        {
            Address = "56 Test Road",
            BillingPolicy = BillingPolicy.ThreeMonthToggle
        };
        context.Properties.Add(property);
        context.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 });
        await context.SaveChangesAsync();

        var created = await service.CreateTaskAsync(new InspectionTaskCreateDto
        {
            PropertyId = property.Id,
            Type = 2,
            ScheduledAt = "2026-06-10T10:00:00+12:00",
            IsBillable = false
        });

        Assert.False(created.IsBillable);
        Assert.False((await context.InspectionTasks.SingleAsync()).IsBillable);
    }

    [Fact]
    public async Task UpdateTaskPersistsManualChargedChoiceWhenPolicySuggestsFree()
    {
        await using var context = CreateContext();
        var service = CreateService(context);
        var property = new Property
        {
            Address = "78 Test Lane",
            BillingPolicy = BillingPolicy.ThreeMonthToggle
        };
        context.Properties.Add(property);
        context.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 });
        await context.SaveChangesAsync();
        context.InspectionRecords.Add(new InspectionRecord
        {
            PropertyId = property.Id,
            ExecutionDate = DateTimeOffset.Parse("2026-06-01T10:00:00+12:00"),
            Type = InspectionType.Routine,
            IsCharged = true
        });
        var task = new InspectionTask
        {
            PropertyId = property.Id,
            ScheduledAt = DateTimeOffset.Parse("2026-06-10T10:00:00+12:00"),
            Type = InspectionType.Routine,
            IsBillable = false
        };
        context.InspectionTasks.Add(task);
        await context.SaveChangesAsync();

        var updated = await service.UpdateTaskAsync(task.Id, new InspectionTaskUpdateDto
        {
            PropertyId = property.Id,
            Type = 2,
            ScheduledAt = "2026-06-10T10:00:00+12:00",
            IsBillable = true
        });

        Assert.True(updated);
        Assert.True((await context.InspectionTasks.SingleAsync()).IsBillable);
    }

    [Fact]
    public async Task CreateTaskRejectsMissingTaskType()
    {
        await using var context = CreateContext();
        var service = CreateService(context);
        context.Properties.Add(new Property
        {
            Address = "34 Test Avenue",
            BillingPolicy = BillingPolicy.ThreeMonthToggle
        });
        await context.SaveChangesAsync();

        var ex = await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CreateTaskAsync(new InspectionTaskCreateDto
            {
                PropertyId = 1,
                Type = 99,
                ScheduledAt = "2026-06-10T10:00:00+12:00",
                IsBillable = true
            }));

        Assert.Contains("任务类型", ex.Message);
        Assert.Empty(await context.InspectionTasks.ToListAsync());
    }

    [Fact]
    public async Task WaitUntilIsKeptUntilItIsClearedOrATimeIsSet()
    {
        await using var context = CreateContext();
        var service = CreateService(context);
        var property = new Property { Address = "90 Test Street" };
        context.Properties.Add(property);
        context.TaskTypes.Add(new TaskType { Id = 5, Name = "Viewing" });
        await context.SaveChangesAsync();

        var created = await service.CreateTaskAsync(new InspectionTaskCreateDto
        {
            PropertyId = property.Id,
            Type = 5,
            WaitUntil = "2027-01-05"
        });
        Assert.Equal("2027-01-05", created.WaitUntil);
        Assert.Null(created.ScheduledAt);

        async Task<DateOnly?> UpdateAsync(string? waitUntil, string? scheduledAt = null)
        {
            await service.UpdateTaskAsync(created.Id, new InspectionTaskUpdateDto
            {
                PropertyId = property.Id,
                Type = 5,
                WaitUntil = waitUntil,
                ScheduledAt = scheduledAt
            });
            return (await context.InspectionTasks.AsNoTracking().SingleAsync()).WaitUntil;
        }

        // Callers that do not send the field, such as an older open tab, leave it alone.
        Assert.Equal(new DateOnly(2027, 1, 5), await UpdateAsync(null));
        Assert.Equal(new DateOnly(2027, 1, 12), await UpdateAsync("2027-01-12"));
        Assert.Null(await UpdateAsync(""));
        await UpdateAsync("2027-01-12");
        Assert.Null(await UpdateAsync("2027-01-12", "2027-01-13T10:00:00+13:00"));
    }

    [Fact]
    public async Task UpdateTaskRejectsInvalidWaitUntilAndChangesNothing()
    {
        await using var context = CreateContext();
        var service = CreateService(context);
        var property = new Property { Address = "92 Test Street" };
        context.Properties.Add(property);
        context.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine" });
        await context.SaveChangesAsync();
        context.InspectionTasks.Add(new InspectionTask
        {
            PropertyId = property.Id,
            Type = InspectionType.Routine,
            Notes = "Before",
            WaitUntil = new DateOnly(2027, 1, 5)
        });
        await context.SaveChangesAsync();
        var id = (await context.InspectionTasks.SingleAsync()).Id;

        await Assert.ThrowsAsync<InvalidApiDateException>(() => service.UpdateTaskAsync(id, new InspectionTaskUpdateDto
        {
            PropertyId = property.Id,
            Type = 2,
            Notes = "After",
            WaitUntil = "05/01/2027"
        }));

        var saved = await context.InspectionTasks.AsNoTracking().SingleAsync();
        Assert.Equal("Before", saved.Notes);
        Assert.Equal(new DateOnly(2027, 1, 5), saved.WaitUntil);
    }

    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static InspectionTaskService CreateService(AppDbContext context)
    {
        var provider = new ServiceCollection()
            .AddSingleton<IGoogleSyncService, NoopGoogleSyncService>()
            .BuildServiceProvider();

        return new InspectionTaskService(
            context,
            NullLogger<InspectionTaskService>.Instance,
            provider.GetRequiredService<IServiceScopeFactory>());
    }

    private sealed class NoopGoogleSyncService : IGoogleSyncService
    {
        public Task SyncTaskToCalendarAsync(InspectionTask task, string action) => Task.CompletedTask;
        public Task SyncAllTasksToSheetsAsync() => Task.CompletedTask;
        public Task<int> SyncAllTasksToCalendarAsync() => Task.FromResult(0);
    }
}
