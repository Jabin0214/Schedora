using Google.Apis.Http;
using Google.Apis.Services;
using Google.Apis.Sheets.v4;
using InspectionApi.Controllers;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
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

    [Fact]
    public async Task SheetsSyncReplacesOldRowsInOneWrite()
    {
        await using var context = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        context.Properties.Add(new Property { Id = 1, Address = "1 Test Road" });
        context.InspectionTasks.Add(new InspectionTask { Id = 1, PropertyId = 1, Type = InspectionType.Routine });
        await context.SaveChangesAsync();
        // Four old rows, one of them six cells wide.
        var sheets = new FakeSheets("""{"values":[["a"],["b","c","d","e","f","g"],["h"],["i"]]}""");

        await new TestSync(context, sheets).SyncAllTasksToSheetsAsync();

        Assert.Equal(["GET", "PUT"], sheets.Requests.Select(r => r.Method));
        using var body = System.Text.Json.JsonDocument.Parse(sheets.Requests[1].Body);
        var rows = body.RootElement.GetProperty("values").EnumerateArray()
            .Select(row => row.EnumerateArray().Select(cell => cell.GetString()).ToArray()).ToArray();
        Assert.Equal(4, rows.Length);
        Assert.All(rows, row => Assert.Equal(6, row.Length));
        Assert.Equal("'1 Test Road", rows[1][0]);
        Assert.All(rows[2].Concat(rows[3]), cell => Assert.Equal("", cell));
    }

    [Theory]
    [InlineData("2026-12-25T07:59:00", "2026-12-25T08:00:00")]
    [InlineData("2026-12-25T08:00:00", "2026-12-26T08:00:00")]
    [InlineData("2026-12-31T20:00:00", "2027-01-01T08:00:00")]
    public void DailySyncRunsAtTheNextSyncHour(string now, string expected)
    {
        Assert.Equal(DateTime.Parse(expected), DailySyncBackgroundService.GetNextSync(DateTime.Parse(now), 8));
    }

    private sealed class TestSync(AppDbContext context, FakeSheets sheets) : GoogleSyncService(
        context,
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Google:SheetId"] = "sheet" }).Build(),
        NullLogger<GoogleSyncService>.Instance)
    {
        protected override SheetsService BuildSheetsService() => new(new BaseClientService.Initializer
        {
            HttpClientFactory = sheets,
            GZipEnabled = false,
        });
    }

    private sealed class FakeSheets(string existing) : HttpClientFactory
    {
        public List<(string Method, string Body)> Requests { get; } = [];

        protected override HttpMessageHandler CreateHandler(CreateHttpClientArgs args) => new Handler(this, existing);

        private sealed class Handler(FakeSheets owner, string existing) : HttpMessageHandler
        {
            protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            {
                var body = request.Content == null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
                owner.Requests.Add((request.Method.Method, body));
                return new HttpResponseMessage(System.Net.HttpStatusCode.OK)
                {
                    RequestMessage = request,
                    Content = new StringContent(request.Method == HttpMethod.Get ? existing : "{}", System.Text.Encoding.UTF8, "application/json"),
                };
            }
        }
    }

    private sealed class StubSync(int failed) : IGoogleSyncService
    {
        public Task SyncTaskToCalendarAsync(InspectionTask task, string action) => Task.CompletedTask;
        public Task SyncAllTasksToSheetsAsync() => Task.CompletedTask;
        public Task<int> SyncAllTasksToCalendarAsync() => Task.FromResult(failed);
    }
}
