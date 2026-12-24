using InspectionApi.Controllers;
using InspectionApi.Models;
using InspectionApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

public class GoogleSyncServiceTests
{
    [Theory]
    [InlineData(2, "例行检查")]
    [InlineData(4, "Pre-sale Inspection")]
    [InlineData(9, "检查")]
    public void TypeLabelUsesConfiguredNameForCustomTypes(int typeId, string expected)
    {
        var typeNames = new Dictionary<int, string> { [2] = "Routine", [4] = "Pre-sale Inspection" };

        Assert.Equal(expected, GoogleSyncService.GetTypeLabel((InspectionType)typeId, typeNames));
    }

    [Theory]
    [InlineData("0211234567", "'0211234567")]
    [InlineData("=call first", "'=call first")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void SheetTextIsNotReinterpretedAsNumberOrFormula(string? value, string expected)
    {
        Assert.Equal(expected, GoogleSyncService.ToSheetText(value));
    }

    [Theory]
    [InlineData(0, 200)]
    [InlineData(2, 502)]
    public async Task CalendarSyncReportsTasksThatFailed(int failed, int expectedStatus)
    {
        var controller = new GoogleSyncController(new StubSync(failed), NullLogger<GoogleSyncController>.Instance);

        Assert.Equal(expectedStatus, Assert.IsAssignableFrom<ObjectResult>(await controller.SyncCalendar()).StatusCode);
        Assert.Equal(expectedStatus, Assert.IsAssignableFrom<ObjectResult>(await controller.SyncAll()).StatusCode);
    }

    private sealed class StubSync(int failed) : IGoogleSyncService
    {
        public Task SyncTaskToCalendarAsync(InspectionTask task, string action) => Task.CompletedTask;
        public Task SyncAllTasksToSheetsAsync() => Task.CompletedTask;
        public Task<int> SyncAllTasksToCalendarAsync() => Task.FromResult(failed);
    }
}
