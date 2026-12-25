using System.Net;
using System.Text;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

public class AiTaskDraftServiceTests
{
    [Fact]
    public async Task CreateDraftReturnsPropertyCandidatesForPartialAddress()
    {
        await using var context = CreateContext();
        context.Properties.AddRange(
            new Property { Address = "12 Queen Street, Auckland", BillingPolicy = BillingPolicy.ThreeMonthToggle },
            new Property { Address = "88 Queen Street, Auckland", BillingPolicy = BillingPolicy.SixMonthFree },
            new Property { Address = "45 King Road, Auckland", BillingPolicy = BillingPolicy.ThreeMonthToggle });
        context.TaskTypes.AddRange(
            new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 },
            new TaskType { Id = 3, Name = "Other", Color = "default", DisplayOrder = 1 });
        await context.SaveChangesAsync();

        var service = new AiTaskDraftService(
            context,
            new FakeExtractor(new AiTaskDraftExtractedFields
            {
                AddressQuery = "queen",
                TypeName = "routine",
                IsBillable = false,
                Notes = "Bring keys"
            }),
            NullLogger<AiTaskDraftService>.Instance);

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto
        {
            Text = "routine for queen, bring keys"
        });

        Assert.Equal("needsConfirmation", draft.Status);
        Assert.Equal(2, draft.Type);
        Assert.False(draft.IsBillable);
        Assert.Equal("Bring keys", draft.Notes);
        Assert.Equal(new[] { "12 Queen Street, Auckland", "88 Queen Street, Auckland" },
            draft.PropertyCandidates.Select(c => c.Address).ToArray());
    }

    [Fact]
    public async Task CreateDraftMarksReadyWhenOnlyOnePropertyMatches()
    {
        await using var context = CreateContext();
        context.Properties.AddRange(
            new Property { Address = "12 Queen Street, Auckland", BillingPolicy = BillingPolicy.ThreeMonthToggle },
            new Property { Address = "45 King Road, Auckland", BillingPolicy = BillingPolicy.ThreeMonthToggle });
        context.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 });
        await context.SaveChangesAsync();

        var service = new AiTaskDraftService(
            context,
            new FakeExtractor(new AiTaskDraftExtractedFields
            {
                AddressQuery = "queen",
                TypeName = "routine",
                ScheduledAtIso = "2026-07-14T15:00:00+12:00",
                IsBillable = true
            }),
            NullLogger<AiTaskDraftService>.Instance);

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto
        {
            Text = "routine tomorrow 3pm for queen"
        });

        Assert.Equal("ready", draft.Status);
        Assert.Single(draft.PropertyCandidates);
        Assert.Equal(draft.PropertyCandidates[0].PropertyId, draft.PropertyId);
        Assert.Equal("2026-07-14T15:00:00.0000000+12:00", draft.ScheduledAt);
    }

    // A number must match as a whole, and a partly matching address is only a suggestion.
    [Theory]
    [InlineData("12 queen", "112 Queen Street", false)]
    [InlineData("5/20", "15/20 King Road", false)]
    [InlineData("12 queen", "88 Queen Street", false)]
    [InlineData("5/20 king", "20/5 King Road", false)]
    [InlineData("12", "120 King Road", null)]
    [InlineData("12 queen", "12 Queen Street", true)]
    [InlineData("12 queen", "12A Queen Street", true)]
    [InlineData("811/32", "811/32 Swanson street", true)]
    [InlineData("811 swanson", "811/32 Swanson street", true)]
    public async Task OnlyAFullAddressMatchIsSelected(string query, string address, bool? selected)
    {
        await using var context = CreateContext();
        context.Properties.Add(new Property { Address = address, BillingPolicy = BillingPolicy.ThreeMonthToggle });
        await context.SaveChangesAsync();
        var service = new AiTaskDraftService(
            context,
            new FakeExtractor(new AiTaskDraftExtractedFields { AddressQuery = query }),
            NullLogger<AiTaskDraftService>.Instance);

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto { Text = "inspection please" });

        Assert.Equal(selected.HasValue ? 1 : 0, draft.PropertyCandidates.Count);
        Assert.Equal(selected == true, draft.PropertyId.HasValue);
        Assert.Equal(selected == true ? "ready" : "needsConfirmation", draft.Status);
    }

    [Fact]
    public async Task CreateDraftReturnsEditableDraftWhenAiDoesNotFindAddress()
    {
        await using var context = CreateContext();
        context.Properties.Add(new Property
        {
            Address = "12 Queen Street, Auckland",
            BillingPolicy = BillingPolicy.ThreeMonthToggle
        });
        context.TaskTypes.AddRange(
            new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 },
            new TaskType { Id = 3, Name = "Other", Color = "default", DisplayOrder = 1 });
        await context.SaveChangesAsync();

        var service = new AiTaskDraftService(
            context,
            new FakeExtractor(new AiTaskDraftExtractedFields
            {
                AddressQuery = null!,
                TypeName = "routine",
                ScheduledAtIso = "2026-07-23T10:00:00+12:00",
                IsBillable = true,
                Notes = "Call tenant first"
            }),
            NullLogger<AiTaskDraftService>.Instance);

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto
        {
            Text = "routine tomorrow, call tenant first"
        });

        Assert.Equal("needsConfirmation", draft.Status);
        Assert.Null(draft.PropertyId);
        Assert.Empty(draft.AddressQuery);
        Assert.Empty(draft.PropertyCandidates);
        Assert.Equal(2, draft.Type);
        Assert.True(draft.IsBillable);
        Assert.Equal("Call tenant first", draft.Notes);
        Assert.Equal("2026-07-23T10:00:00.0000000+12:00", draft.ScheduledAt);
    }

    [Fact]
    public async Task CreateDraftUsesLocalParsingForClearChineseRoutineRequest()
    {
        await using var context = CreateContext();
        context.Properties.AddRange(
            new Property { Address = "811/32 Swanson street City Centre (Auckland City)", BillingPolicy = BillingPolicy.ThreeMonthToggle },
            new Property { Address = "1106/32 Swanson street City Centre (Auckland City)", BillingPolicy = BillingPolicy.ThreeMonthToggle });
        context.TaskTypes.AddRange(
            new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 },
            new TaskType { Id = 3, Name = "Other", Color = "default", DisplayOrder = 1 });
        await context.SaveChangesAsync();

        var extractor = new CountingExtractor(new AiTaskDraftExtractedFields
        {
            AddressQuery = "wrong",
            TypeName = "Other"
        });
        var service = new AiTaskDraftService(
            context,
            extractor,
            NullLogger<AiTaskDraftService>.Instance);

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto
        {
            Text = "811/32 周二下午三点例行检查"
        });

        Assert.Equal(0, extractor.CallCount);
        Assert.Equal("811/32", draft.AddressQuery);
        Assert.Equal(2, draft.Type);
        Assert.Null(draft.IsBillable);
        var nzTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Pacific/Auckland");
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, nzTimeZone).DateTime);
        var daysUntilTuesday = ((int)DayOfWeek.Tuesday - (int)today.DayOfWeek + 7) % 7;
        if (daysUntilTuesday == 0)
            daysUntilTuesday = 7;
        var expectedDate = today.AddDays(daysUntilTuesday);
        var expectedScheduledAt = new DateTimeOffset(
            expectedDate.Year,
            expectedDate.Month,
            expectedDate.Day,
            15,
            0,
            0,
            nzTimeZone.GetUtcOffset(expectedDate.ToDateTime(new TimeOnly(15, 0))));
        Assert.Equal(expectedScheduledAt.ToString("O"), draft.ScheduledAt);
        Assert.Contains(draft.PropertyCandidates, candidate =>
            candidate.Address == "811/32 Swanson street City Centre (Auckland City)");
    }

    // The clock is Monday 21 December 2026, 11:00 in Auckland (still Sunday in UTC).
    [Theory]
    [InlineData("811/32 周三下午3点例行", "2026-12-23T15:00", "811/32")]
    [InlineData("811/32 下周三下午3点例行", "2026-12-30T15:00", "811/32")]
    [InlineData("811/32 这周五上午9点例行", "2026-12-25T09:00", "811/32")]
    [InlineData("811/32 周一下午3点例行", "2026-12-28T15:00", "811/32")]
    [InlineData("811/32 明天下午3点半例行", "2026-12-22T15:30", "811/32")]
    [InlineData("811/32 明天下午3点15例行", "2026-12-22T15:15", "811/32")]
    [InlineData("811/32 明天三点一刻例行", "2026-12-22T15:15", "811/32")]
    [InlineData("明天10点十五分去811/32例行", "2026-12-22T10:15", "811/32")]
    [InlineData("明天 10:30 12 Queen St 例行", "2026-12-22T10:30", "12")]
    [InlineData("明天下午3点11/32例行", "2026-12-22T15:00", "11/32")]
    [InlineData("明天 12am 12 Sam St 例行", "2026-12-22T00:00", "12")]
    [InlineData("12 Sam St 明天 12:00 例行", "2026-12-22T12:00", "12")]
    public async Task LocalParsingReadsNzDateTimeAndAddress(string text, string expectedLocal, string expectedAddress)
    {
        var (draft, aiCalls) = await DraftAtFixedTime(text);

        Assert.Equal(0, aiCalls);
        Assert.StartsWith(expectedLocal, draft.ScheduledAt);
        Assert.EndsWith("+13:00", draft.ScheduledAt);
        Assert.Equal(expectedAddress, draft.AddressQuery);
    }

    [Theory]
    [InlineData("811/32 下下周三下午3点例行")]
    [InlineData("811/32 12月24日周四下午3点例行")]
    [InlineData("811/32 后天下午3点例行")]
    public async Task DatesTheLocalParserCannotReadGoToTheAiExtractor(string text)
    {
        var (_, aiCalls) = await DraftAtFixedTime(text);

        Assert.Equal(1, aiCalls);
    }

    [Theory]
    [InlineData("811/32 明天下午3点例行", null)]
    [InlineData("811/32 明天下午3点例行 收费", true)]
    [InlineData("811/32 明天下午3点例行 不收费", false)]
    [InlineData("811/32 明天下午3点例行 不用收费", false)]
    [InlineData("811/32 明天下午3点 routine no charge", false)]
    public async Task BillingIsOnlySetWhenTheTextMentionsIt(string text, bool? expected)
    {
        var (draft, _) = await DraftAtFixedTime(text);

        Assert.Equal(expected, draft.IsBillable);
    }

    [Fact]
    public async Task LocalParsingKeepsExtraInstructionsAsNotes()
    {
        var (draft, aiCalls) = await DraftAtFixedTime("811/32 明天下午3点例行，免费，带钥匙，先打电话");

        Assert.Equal(0, aiCalls);
        Assert.False(draft.IsBillable);
        Assert.Equal("带钥匙，先打电话", draft.Notes);
    }

    private static async Task<(AiTaskDraftResponseDto Draft, int AiCalls)> DraftAtFixedTime(string text)
    {
        await using var context = CreateContext();
        context.TaskTypes.Add(new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 });
        await context.SaveChangesAsync();
        var extractor = new CountingExtractor(new AiTaskDraftExtractedFields());
        var service = new AiTaskDraftService(
            context,
            extractor,
            NullLogger<AiTaskDraftService>.Instance,
            new FixedClock(new DateTimeOffset(2026, 12, 20, 22, 0, 0, TimeSpan.Zero)));

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto { Text = text });
        return (draft, extractor.CallCount);
    }

    private sealed class FixedClock(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    [Fact]
    public async Task CreateDraftFallsBackToAiForAmbiguousChineseRequest()
    {
        await using var context = CreateContext();
        context.TaskTypes.Add(new TaskType { Id = 3, Name = "Other", Color = "default", DisplayOrder = 0 });
        await context.SaveChangesAsync();

        var extractor = new CountingExtractor(new AiTaskDraftExtractedFields
        {
            AddressQuery = "811/32",
            TypeName = "Other",
            Notes = "看看"
        });
        var service = new AiTaskDraftService(
            context,
            extractor,
            NullLogger<AiTaskDraftService>.Instance);

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto
        {
            Text = "811/32 周二下午看看"
        });

        Assert.Equal(1, extractor.CallCount);
        Assert.Equal("看看", draft.Notes);
    }

    [Fact]
    public async Task ExtractorTreatsEmptyAssistantContentAsProviderFailure()
    {
        using var httpClient = new HttpClient(new StubHttpMessageHandler("""
            {"choices":[{"message":{"content":""}}]}
            """));
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Ai:ApiKey"] = "test-key",
                ["Ai:BaseUrl"] = "https://api.example.test",
                ["Ai:Model"] = "deepseek-v4-flash"
            })
            .Build();
        var extractor = new AiTaskDraftExtractor(
            httpClient,
            config,
            NullLogger<AiTaskDraftExtractor>.Instance);

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            extractor.ExtractAsync(new AiTaskDraftRequestDto
            {
                Text = "811/32 周二下午三点例行检查"
            }, ["Routine"]));

        Assert.Equal("AI provider returned empty message content.", ex.Message);
    }

    [Fact]
    public async Task ExtractorRetriesWhenAssistantContentIsInvalidJson()
    {
        var handler = new StubHttpMessageHandler(
            """
            {"choices":[{"message":{"content":"{\"addressQuery\":\"811/32\",\"scheduledAtIso\":\"2026-07"}}]}
            """,
            """
            {"choices":[{"message":{"content":"{\"addressQuery\":\"811/32\",\"scheduledAtIso\":\"2026-07-28T15:00:00+12:00\",\"typeName\":\"Routine\",\"isBillable\":null,\"notes\":null}"}}]}
            """);
        using var httpClient = new HttpClient(handler);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Ai:ApiKey"] = "test-key",
                ["Ai:BaseUrl"] = "https://api.example.test",
                ["Ai:Model"] = "deepseek-v4-flash"
            })
            .Build();
        var extractor = new AiTaskDraftExtractor(
            httpClient,
            config,
            NullLogger<AiTaskDraftExtractor>.Instance);

        var fields = await extractor.ExtractAsync(new AiTaskDraftRequestDto
        {
            Text = "811/32 周二下午三点例行检查"
        }, ["Routine"]);

        Assert.Equal("811/32", fields.AddressQuery);
        Assert.Equal("2026-07-28T15:00:00+12:00", fields.ScheduledAtIso);
        Assert.Equal(2, handler.SendCount);
    }

    [Fact]
    public async Task AddedTaskTypesAreOfferedToTheAiAndSelected()
    {
        await using var context = CreateContext();
        context.TaskTypes.AddRange(
            new TaskType { Id = 2, Name = "Routine", Color = "green", DisplayOrder = 0 },
            new TaskType { Id = 3, Name = "Other", Color = "default", DisplayOrder = 1 },
            new TaskType { Id = 5, Name = "Viewing", Color = "gold", DisplayOrder = 2 });
        await context.SaveChangesAsync();
        var handler = new StubHttpMessageHandler(
            """
            {"choices":[{"message":{"content":"{\"addressQuery\":\"12 queen\",\"typeName\":\"Viewing\"}"}}]}
            """);
        using var httpClient = new HttpClient(handler);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Ai:ApiKey"] = "test-key" })
            .Build();
        var service = new AiTaskDraftService(
            context,
            new AiTaskDraftExtractor(httpClient, config, NullLogger<AiTaskDraftExtractor>.Instance),
            NullLogger<AiTaskDraftService>.Instance);

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto { Text = "明天三点带人看 12 queen" });

        Assert.Equal(5, draft.Type);
        using var body = System.Text.Json.JsonDocument.Parse(handler.LastRequestBody);
        var prompt = body.RootElement.GetProperty("messages")[0].GetProperty("content").GetString();
        Assert.Contains("from this list: \"Routine\", \"Other\", \"Viewing\";", prompt);
        Assert.Contains("\"addressQuery\": \"811/32\"", prompt);
    }

    [Fact]
    public async Task RenamedBuiltInTypeIsStillSelected()
    {
        await using var context = CreateContext();
        context.TaskTypes.AddRange(
            new TaskType { Id = 2, Name = "定期检查", Color = "green", DisplayOrder = 0 },
            new TaskType { Id = 3, Name = "Other", Color = "default", DisplayOrder = 1 });
        await context.SaveChangesAsync();
        var service = new AiTaskDraftService(
            context, new FakeExtractor(new AiTaskDraftExtractedFields()), NullLogger<AiTaskDraftService>.Instance);

        var draft = await service.CreateDraftAsync(new AiTaskDraftRequestDto { Text = "12 queen 明天下午三点例行" });

        Assert.Equal(2, draft.Type);
    }

    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private sealed class FakeExtractor : IAiTaskDraftExtractor
    {
        private readonly AiTaskDraftExtractedFields _fields;

        public FakeExtractor(AiTaskDraftExtractedFields fields)
        {
            _fields = fields;
        }

        public Task<AiTaskDraftExtractedFields> ExtractAsync(
            AiTaskDraftRequestDto request,
            IReadOnlyList<string> typeNames,
            CancellationToken cancellationToken = default) => Task.FromResult(_fields);
    }

    private sealed class CountingExtractor : IAiTaskDraftExtractor
    {
        private readonly AiTaskDraftExtractedFields _fields;
        public int CallCount { get; private set; }

        public CountingExtractor(AiTaskDraftExtractedFields fields)
        {
            _fields = fields;
        }

        public Task<AiTaskDraftExtractedFields> ExtractAsync(
            AiTaskDraftRequestDto request,
            IReadOnlyList<string> typeNames,
            CancellationToken cancellationToken = default)
        {
            CallCount++;
            return Task.FromResult(_fields);
        }
    }

    private sealed class StubHttpMessageHandler : HttpMessageHandler
    {
        private readonly Queue<string> _responseBodies;
        public string LastRequestBody { get; private set; } = string.Empty;
        public int SendCount { get; private set; }

        public StubHttpMessageHandler(params string[] responseBodies)
        {
            _responseBodies = new Queue<string>(responseBodies);
        }

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            SendCount++;
            LastRequestBody = request.Content!.ReadAsStringAsync(cancellationToken).Result;
            var responseBody = _responseBodies.Count > 1
                ? _responseBodies.Dequeue()
                : _responseBodies.Peek();

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(responseBody, Encoding.UTF8, "application/json")
            });
        }
    }
}
