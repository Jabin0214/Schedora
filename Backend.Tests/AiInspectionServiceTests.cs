using System.Net;
using System.Text;
using InspectionApi.Controllers;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

public class AiInspectionServiceTests
{
    [Fact]
    public async Task PolishInspectionNotesReturnsCachedResultForIdenticalRequest()
    {
        var handler = new StubHttpMessageHandler("""
            {"choices":[{"message":{"content":"{\"englishGeneralText\":\"General Notes\\n- Overall Presentation: Test\",\"englishTenantText\":\"Tenant text\",\"englishLandlordText\":\"Owner text\",\"chineseReferenceText\":\"中文\",\"summary\":\"summary\"}"}}]}
            """);
        using var httpClient = new HttpClient(handler);
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var service = new AiInspectionService(
            httpClient,
            CreateConfig(),
            cache,
            NullLogger<AiInspectionService>.Instance,
            CreateContext());
        var request = new AiInspectionPolishRequestDto
        {
            Address = "12 Queen Street, Auckland",
            InspectionType = "Routine",
            Notes = "rangehood filter dirty",
            IsBillable = true
        };

        var first = await service.PolishInspectionNotesAsync(request);
        var second = await service.PolishInspectionNotesAsync(request);

        Assert.Equal("summary", first.Summary);
        Assert.Equal(first.EnglishGeneralText, second.EnglishGeneralText);
        Assert.Equal(1, handler.SendCount);
    }

    [Fact]
    public async Task PolishInspectionNotesReturnsPlainTextGeneralNotesWhenProviderAddsBold()
    {
        var handler = new StubHttpMessageHandler("""
            {"choices":[{"message":{"content":"{\"englishGeneralText\":\"**General Notes**\\n\\n__Move-in Checks & Observations:__\\n\\n- **Smoke alarms** — No issues identified.\"}"}}]}
            """);
        using var httpClient = new HttpClient(handler);
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var service = new AiInspectionService(httpClient, CreateConfig(), cache, NullLogger<AiInspectionService>.Instance, CreateContext());

        var result = await service.PolishInspectionNotesAsync(new AiInspectionPolishRequestDto
        {
            InspectionType = "搬入",
            Notes = "dryer knob loose",
            TenantNotes = ""
        });

        Assert.Equal("General Notes\n\nMove-in Checks & Observations:\n\n- Smoke alarms — No issues identified.", result.EnglishGeneralText);
    }

    [Theory]
    [InlineData("Routine", "full", null, 6000)]
    [InlineData("Routine", "generalOnly", null, 1200)]
    [InlineData("Routine", "generalOnly", "clean the oven", 6000)]
    [InlineData("Move In", "generalOnly", null, 6000)]
    public async Task ReplyLimitLeavesRoomForTheRequestedOutput(string type, string mode, string? tenantNotes, int expected)
    {
        var handler = new StubHttpMessageHandler("""{"choices":[{"message":{"content":"{}"}}]}""");
        using var httpClient = new HttpClient(handler);
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var service = new AiInspectionService(httpClient, CreateConfig(), cache, NullLogger<AiInspectionService>.Instance, CreateContext());

        await service.PolishInspectionNotesAsync(new AiInspectionPolishRequestDto
        {
            InspectionType = type, Notes = "dirty oven", TenantNotes = tenantNotes, OutputMode = mode
        });

        using var sent = System.Text.Json.JsonDocument.Parse(handler.LastRequestBody!);
        Assert.Equal(expected, sent.RootElement.GetProperty("max_tokens").GetInt32());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("please clean the oven")]
    public async Task SavedExtraRequirementsAreSentAndReplaceTheCachedReply(string? tenantNotes)
    {
        var handler = new StubHttpMessageHandler("""{"choices":[{"message":{"content":"{}"}}]}""");
        using var httpClient = new HttpClient(handler);
        using var cache = new MemoryCache(new MemoryCacheOptions());
        await using var context = CreateContext();
        var service = new AiInspectionService(httpClient, CreateConfig(), cache, NullLogger<AiInspectionService>.Instance, context);
        var settings = new SettingsController(context);
        var request = new AiInspectionPolishRequestDto { InspectionType = "Routine", Notes = "dirty oven", TenantNotes = tenantNotes };

        await service.PolishInspectionNotesAsync(request);
        Assert.DoesNotContain("Additional requirements", handler.LastRequestBody);

        Assert.IsType<NoContentResult>(await settings.UpdateAiInspectionExtraRequirements(
            new AiInspectionExtraRequirementsDto { Text = "  Always say Kia ora  " }));
        await service.PolishInspectionNotesAsync(request);

        Assert.Equal(2, handler.SendCount);
        Assert.Contains("Always say Kia ora", handler.LastRequestBody);
    }

    [Fact]
    public async Task ExtraRequirementsStartBlankAndIgnoreTheOldUnusedPrompt()
    {
        await using var context = CreateContext();
        context.SystemSettings.Add(new SystemSetting { Key = "AiInspectionReportPrompt", Value = "old copy of the built-in prompt" });
        await context.SaveChangesAsync();

        var result = await new SettingsController(context).GetAiInspectionExtraRequirements();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        Assert.Equal(string.Empty, Assert.IsType<AiInspectionExtraRequirementsDto>(ok.Value).Text);
    }

    private static AppDbContext CreateContext() => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static IConfiguration CreateConfig() =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Ai:ApiKey"] = "test-key",
                ["Ai:BaseUrl"] = "https://api.example.test",
                ["Ai:Model"] = "deepseek-v4-flash"
            })
            .Build();

    private sealed class StubHttpMessageHandler : HttpMessageHandler
    {
        private readonly string _responseBody;
        public int SendCount { get; private set; }
        public string? LastRequestBody { get; private set; }

        public StubHttpMessageHandler(string responseBody)
        {
            _responseBody = responseBody;
        }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            SendCount++;
            LastRequestBody = await request.Content!.ReadAsStringAsync(cancellationToken);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(_responseBody, Encoding.UTF8, "application/json")
            };
        }
    }
}
