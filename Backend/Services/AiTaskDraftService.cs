using System.Globalization;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services
{
    public class AiTaskDraftService : IAiTaskDraftService
    {
        private readonly AppDbContext _context;
        private readonly IAiTaskDraftExtractor _extractor;
        private readonly ILogger<AiTaskDraftService> _logger;
        private readonly TimeProvider _clock;

        internal static readonly TimeZoneInfo NzTimeZone =
            TimeZoneInfo.FindSystemTimeZoneById("Pacific/Auckland");

        public AiTaskDraftService(
            AppDbContext context,
            IAiTaskDraftExtractor extractor,
            ILogger<AiTaskDraftService> logger,
            TimeProvider? clock = null)
        {
            _clock = clock ?? TimeProvider.System;
            _context = context;
            _extractor = extractor;
            _logger = logger;
        }

        public async Task<AiTaskDraftResponseDto> CreateDraftAsync(
            AiTaskDraftRequestDto request,
            CancellationToken cancellationToken = default)
        {
            var taskTypes = await _context.TaskTypes
                .AsNoTracking()
                .OrderBy(t => t.DisplayOrder)
                .ToListAsync(cancellationToken);
            var extracted = TryExtractLocally(request.Text, NzToday())
                ?? await _extractor.ExtractAsync(request, taskTypes.Select(t => t.Name).ToList(), cancellationToken);
            var addressQuery = extracted.AddressQuery?.Trim() ?? string.Empty;
            var (candidates, isFullMatch) = await FindPropertyCandidatesAsync(addressQuery, cancellationToken);
            // A partly matching address (right street, wrong number) is a suggestion, never the answer.
            var isReady = candidates.Count == 1 && isFullMatch;
            var typeId = ResolveTaskType(extracted.TypeName, taskTypes);

            var response = new AiTaskDraftResponseDto
            {
                Status = isReady ? "ready" : "needsConfirmation",
                Type = typeId,
                IsBillable = extracted.IsBillable,
                Notes = string.IsNullOrWhiteSpace(extracted.Notes) ? null : extracted.Notes.Trim(),
                AddressQuery = addressQuery,
                PropertyCandidates = candidates
            };

            if (TryParseScheduledAt(extracted.ScheduledAtIso, out var scheduledAt))
                response.ScheduledAt = scheduledAt.ToString("O");

            if (isReady)
            {
                response.PropertyId = candidates[0].PropertyId;
                response.PropertyAddress = candidates[0].Address;
            }

            _logger.LogInformation(
                "AI task draft created with status {Status} and {CandidateCount} property candidates",
                response.Status,
                candidates.Count);

            return response;
        }

        private DateOnly NzToday() =>
            DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(_clock.GetUtcNow(), NzTimeZone).DateTime);

        // Handles the common short phrases without a provider call. Anything it cannot read
        // with confidence returns null so the AI extractor decides instead.
        private static AiTaskDraftExtractedFields? TryExtractLocally(string text, DateOnly today)
        {
            var normalized = Normalize(text);
            if (!TryExtractTaskType(normalized, out var typeName))
                return null;

            if (!TryExtractDay(normalized, today, out var date))
                return null;

            if (!TryExtractTime(normalized, out var time, out var timeText))
                return null;

            // Remove the time first so "10:30" is never read as street number 10.
            var withoutTime = normalized.Replace(timeText, " ");
            if (!TryExtractAddressQuery(withoutTime, out var addressQuery))
                return null;

            var local = date.ToDateTime(time);
            return new AiTaskDraftExtractedFields
            {
                AddressQuery = addressQuery,
                ScheduledAtIso = new DateTimeOffset(local, NzTimeZone.GetUtcOffset(local)).ToString("O"),
                TypeName = typeName,
                IsBillable = TryExtractBilling(normalized),
                Notes = ExtractNotes(text, today)
            };
        }

        private static bool TryExtractAddressQuery(string text, out string addressQuery)
        {
            // Explicit boundaries: \b does not separate digits from adjacent Chinese characters.
            var match = Regex.Match(text, @"(?<![a-z0-9/])\d+[a-z]?/\d+[a-z]?(?![a-z0-9])");
            if (!match.Success)
                match = Regex.Match(text, @"(?<![a-z0-9/])\d+[a-z]?(?![a-z0-9])");

            addressQuery = match.Success ? match.Value : string.Empty;
            return match.Success;
        }

        // Comma-separated parts that carry no task field are extra instructions ("带钥匙").
        private static string? ExtractNotes(string text, DateOnly today)
        {
            var parts = Regex.Split(text, @"[,，;；。\r\n]+")
                .Select(part => part.Trim())
                .Where(part => part.Length > 0)
                .Where(part =>
                {
                    var normalized = Normalize(part);
                    return !TryExtractTaskType(normalized, out _)
                        && !TryExtractDay(normalized, today, out _)
                        && !TryExtractTime(normalized, out _, out _)
                        && !TryExtractAddressQuery(normalized, out _)
                        && TryExtractBilling(normalized) is null;
                })
                .ToList();
            return parts.Count == 0 ? null : string.Join("，", parts);
        }

        private static bool TryExtractTaskType(string normalized, out string typeName)
        {
            if (normalized.Contains("例行") || normalized.Contains("routine"))
            {
                typeName = "Routine";
                return true;
            }

            if (normalized.Contains("搬入") || normalized.Contains("入住") || normalized.Contains("move in") || normalized.Contains("movein"))
            {
                typeName = "Move In";
                return true;
            }

            if (normalized.Contains("搬出") || normalized.Contains("退租") || normalized.Contains("move out") || normalized.Contains("moveout"))
            {
                typeName = "Move Out";
                return true;
            }

            typeName = string.Empty;
            return false;
        }

        // Null means the text does not say, so the property's billing cycle decides.
        private static bool? TryExtractBilling(string normalized)
        {
            if (Regex.IsMatch(normalized, @"不\s*(用|要|需要|必)?\s*收费|无需收费|免费|not billable|\bfree\b|\b(no|not|without|don't|do not)\s+charged?\b"))
                return false;

            if (Regex.IsMatch(normalized, @"收费|\bbillable\b|\bcharged?\b"))
                return true;

            return null;
        }

        private static bool TryExtractDay(string normalized, DateOnly today, out DateOnly date)
        {
            date = default;
            // A calendar date ("12月24日", "24号") is left to the AI extractor.
            if (Regex.IsMatch(normalized, @"[\d一二三四五六七八九十]\s*(月|号|日)"))
                return false;

            if (normalized.Contains("今天"))
            {
                date = today;
                return true;
            }

            if (normalized.Contains("明天"))
            {
                date = today.AddDays(1);
                return true;
            }

            var match = Regex.Match(normalized, @"(?<week>下+|这|本)?\s*个?\s*(周|星期|礼拜)(?<day>[一二三四五六日天])");
            if (!match.Success)
                return false;

            var dayIndex = "一二三四五六日".IndexOf(match.Groups["day"].Value.Replace('天', '日'), StringComparison.Ordinal);
            var monday = today.AddDays(-(((int)today.DayOfWeek + 6) % 7));
            switch (match.Groups["week"].Value)
            {
                case "":
                    // A bare weekday means the next one, never today.
                    date = monday.AddDays(dayIndex);
                    if (date <= today)
                        date = date.AddDays(7);
                    return true;
                case "下":
                    date = monday.AddDays(7 + dayIndex);
                    return true;
                case "这" or "本":
                    date = monday.AddDays(dayIndex);
                    return date >= today;
                default:
                    return false;
            }
        }

        private static bool TryExtractTime(string normalized, out TimeOnly time, out string matchedText)
        {
            time = default;
            matchedText = string.Empty;

            var match = Regex.Match(
                normalized,
                @"(?<period>上午|早上|中午|下午|傍晚|晚上)?\s*(?<![\d/:])(?<hour>\d{1,2}|[一二三四五六七八九十两]{1,3})\s*点(?<minute>半|一刻|三刻|\d{2}(?![\d/])|[一二三四五六七八九十]{1,3})?分?");
            if (!match.Success)
                match = Regex.Match(
                    normalized,
                    @"(?<period>上午|早上|中午|下午|傍晚|晚上)?\s*(?<![\d/:])(?<hour>\d{1,2})(:(?<minute>\d{2})(?!\d)\s*(?<ampm>am|pm)?|\s*(?<ampm>am|pm))(?![a-z])");
            if (!match.Success)
                return false;

            var hourText = match.Groups["hour"].Value;
            if (!TryParseNumber(hourText, out var hour))
                return false;

            var minute = 0;
            var minuteText = match.Groups["minute"].Value;
            if (minuteText == "半")
                minute = 30;
            else if (minuteText == "一刻")
                minute = 15;
            else if (minuteText == "三刻")
                minute = 45;
            else if (minuteText.Length > 0 && !TryParseNumber(minuteText, out minute))
                return false;

            var period = match.Groups["ampm"].Success ? match.Groups["ampm"].Value : match.Groups["period"].Value;
            switch (period)
            {
                case "晚上" when hour == 12:
                    return false; // Midnight of which day? Let the AI extractor decide.
                case "下午" or "傍晚" or "晚上" or "pm" when hour < 12:
                case "中午" when hour is >= 1 and <= 3:
                    hour += 12;
                    break;
                case "上午" or "早上" or "am" when hour == 12:
                    hour = 0;
                    break;
                // Inspections are not at 3 am: "三点" without a period means the afternoon.
                case "" when hour is >= 1 and <= 6 && !hourText.StartsWith('0'):
                    hour += 12;
                    break;
            }

            if (hour > 23 || minute > 59)
                return false;

            time = new TimeOnly(hour, minute);
            matchedText = match.Value;
            return true;
        }

        private static bool TryParseNumber(string value, out int number) =>
            int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out number)
            || TryParseChineseNumber(value, out number);

        private static bool TryParseChineseNumber(string value, out int number)
        {
            var map = new Dictionary<char, int>
            {
                ['一'] = 1,
                ['二'] = 2,
                ['两'] = 2,
                ['三'] = 3,
                ['四'] = 4,
                ['五'] = 5,
                ['六'] = 6,
                ['七'] = 7,
                ['八'] = 8,
                ['九'] = 9
            };

            if (value == "十")
            {
                number = 10;
                return true;
            }

            if (value.StartsWith('十') && value.Length == 2 && map.TryGetValue(value[1], out var afterTen))
            {
                number = 10 + afterTen;
                return true;
            }

            if (value.EndsWith('十') && value.Length == 2 && map.TryGetValue(value[0], out var beforeTen))
            {
                number = beforeTen * 10;
                return true;
            }

            if (value.Length == 3 && value[1] == '十' && map.TryGetValue(value[0], out var tens) && map.TryGetValue(value[2], out var ones))
            {
                number = tens * 10 + ones;
                return true;
            }

            if (value.Length == 1 && map.TryGetValue(value[0], out number))
                return true;

            number = default;
            return false;
        }

        private static int ResolveTaskType(string? typeName, IReadOnlyList<TaskType> taskTypes)
        {
            if (taskTypes.Count == 0)
                return (int)InspectionType.Other;

            var normalized = Normalize(typeName ?? string.Empty);
            var alias = normalized switch
            {
                "routine" or "regular" or "inspection" or "例行" or "常规" => "routine",
                "movein" or "move in" or "入住" => "movein",
                "moveout" or "move out" or "退租" or "搬出" => "moveout",
                _ => normalized
            };

            var matched = taskTypes.FirstOrDefault(t => Normalize(t.Name) == alias)
                ?? taskTypes.FirstOrDefault(t => Normalize(t.Name).Replace(" ", "") == alias.Replace(" ", ""));
            // A built-in type keeps its id when it is renamed on the Config page.
            matched ??= alias switch
            {
                "movein" => taskTypes.FirstOrDefault(t => t.Id == (int)InspectionType.MoveIn),
                "moveout" => taskTypes.FirstOrDefault(t => t.Id == (int)InspectionType.MoveOut),
                "routine" => taskTypes.FirstOrDefault(t => t.Id == (int)InspectionType.Routine),
                _ => null
            };
            if (matched != null)
                return matched.Id;

            return taskTypes.FirstOrDefault(t => Normalize(t.Name) == "other")?.Id
                ?? taskTypes[0].Id;
        }

        private async Task<(List<AiTaskDraftPropertyCandidateDto> Candidates, bool IsFullMatch)> FindPropertyCandidatesAsync(
            string? addressQuery,
            CancellationToken cancellationToken)
        {
            var query = Normalize(addressQuery ?? string.Empty);
            if (string.IsNullOrWhiteSpace(query))
                return (new List<AiTaskDraftPropertyCandidateDto>(), false);

            var queryTokens = Tokenize(query);
            var properties = await _context.Properties
                .Where(p => p.IsActive)
                .OrderBy(p => p.Address)
                .ToListAsync(cancellationToken);

            var matches = properties
                .Select(p => new
                {
                    Property = p,
                    Score = ScoreAddressMatch(query, queryTokens, Normalize(p.Address), Tokenize(p.Address))
                })
                .Where(x => x.Score > 0)
                .OrderByDescending(x => x.Score)
                .ThenBy(x => x.Property.Address)
                .Take(5)
                .ToList();

            var candidates = matches
                .Select(x => new AiTaskDraftPropertyCandidateDto
                {
                    PropertyId = x.Property.Id,
                    Address = x.Property.Address,
                    BillingPolicy = x.Property.BillingPolicy.ToString()
                })
                .ToList();
            return (candidates, matches.Count > 0 && matches[0].Score >= FullMatchScore);
        }

        private const int FullMatchScore = 70;

        private static int ScoreAddressMatch(
            string query,
            IReadOnlyList<string> queryTokens,
            string address,
            IReadOnlyList<string> addressTokens)
        {
            if (ContainsWholeNumbers(address, query))
                return 100 + query.Length;

            if (queryTokens.Count == 0)
                return 0;

            var matchedTokens = queryTokens.Count(token =>
                addressTokens.Any(addressToken => TokenMatches(addressToken, token)));

            if (matchedTokens == 0)
                return 0;

            // "5/20" and "20/5" share their numbers but are different units.
            var unitNumber = Regex.Match(query, @"\d+[a-z]?/\d+[a-z]?");
            var isFullMatch = matchedTokens == queryTokens.Count
                && (!unitNumber.Success || ContainsWholeNumbers(address, unitNumber.Value));

            return isFullMatch
                ? FullMatchScore + matchedTokens * 10
                : Math.Min(matchedTokens * 10, FullMatchScore - 1);
        }

        // "12 queen" is not part of "112 queen street".
        private static bool ContainsWholeNumbers(string address, string query) =>
            Regex.IsMatch(address, $@"(?<!\d){Regex.Escape(query)}(?!\d)");

        // Numbers must be equal, although "12" may stand for "12a"; words may be shortened.
        private static bool TokenMatches(string addressToken, string token) =>
            char.IsDigit(token[0])
                ? Regex.IsMatch(addressToken, $@"^{Regex.Escape(token)}(?!\d)")
                : addressToken.Contains(token, StringComparison.Ordinal);

        private static bool TryParseScheduledAt(string? value, out DateTimeOffset scheduledAt)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                scheduledAt = default;
                return false;
            }

            return DateTimeOffset.TryParse(
                value,
                CultureInfo.InvariantCulture,
                DateTimeStyles.RoundtripKind,
                out scheduledAt);
        }

        private static string Normalize(string value) =>
            Regex.Replace(value.Trim().ToLowerInvariant(), @"\s+", " ");

        private static IReadOnlyList<string> Tokenize(string value) =>
            Regex.Split(Normalize(value), @"[^a-z0-9\u4e00-\u9fff]+")
                .Where(token => token.Length > 0)
                .ToArray();
    }

    public class AiTaskDraftExtractor : IAiTaskDraftExtractor
    {
        private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

        private readonly HttpClient _httpClient;
        private readonly IConfiguration _config;
        private readonly ILogger<AiTaskDraftExtractor> _logger;

        public AiTaskDraftExtractor(
            HttpClient httpClient,
            IConfiguration config,
            ILogger<AiTaskDraftExtractor> logger)
        {
            _httpClient = httpClient;
            _config = config;
            _logger = logger;
        }

        public async Task<AiTaskDraftExtractedFields> ExtractAsync(
            AiTaskDraftRequestDto request,
            IReadOnlyList<string> typeNames,
            CancellationToken cancellationToken = default)
        {
            const int maxAttempts = 2;

            for (var attempt = 1; attempt <= maxAttempts; attempt++)
            {
                try
                {
                    return await ExtractOnceAsync(request, typeNames, cancellationToken);
                }
                catch (InvalidOperationException ex) when (attempt < maxAttempts && IsRetryableContentFailure(ex))
                {
                    _logger.LogWarning(
                        ex,
                        "AI task draft returned invalid assistant content; retrying once");
                }
            }

            throw new InvalidOperationException("AI provider request failed.");
        }

        private async Task<AiTaskDraftExtractedFields> ExtractOnceAsync(
            AiTaskDraftRequestDto request,
            IReadOnlyList<string> typeNames,
            CancellationToken cancellationToken)
        {
            var apiKey = _config["Ai:ApiKey"];
            if (string.IsNullOrWhiteSpace(apiKey))
                throw new InvalidOperationException("AI API key is not configured.");

            var baseUrl = (_config["Ai:BaseUrl"] ?? "https://api.deepseek.com").TrimEnd('/');
            var model = _config["Ai:Model"] ?? "deepseek-chat";

            using var httpRequest = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/chat/completions");
            httpRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

            var now = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, AiTaskDraftService.NzTimeZone);
            var payload = new
            {
                model,
                thinking = new { type = "disabled" },
                temperature = 0.1,
                max_tokens = 1000,
                response_format = new { type = "json_object" },
                messages = new[]
                {
                    new { role = "system", content = BuildSystemPrompt(typeNames) },
                    new
                    {
                        role = "user",
                        content = $"Current local time: {now:O} ({now.DayOfWeek})\nTask instruction: {request.Text}"
                    }
                }
            };

            httpRequest.Content = new StringContent(
                JsonSerializer.Serialize(payload, JsonOptions),
                Encoding.UTF8,
                "application/json");

            using var response = await _httpClient.SendAsync(httpRequest, cancellationToken);
            var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "AI task draft request failed with {StatusCode}: {Error}",
                    (int)response.StatusCode,
                    AiProviderError.Describe(responseBody));
                throw new InvalidOperationException("AI provider request failed.");
            }

            var content = ExtractAssistantContent(responseBody);
            AiTaskDraftExtractedFields? fields;
            try
            {
                fields = JsonSerializer.Deserialize<AiTaskDraftExtractedFields>(content, JsonOptions);
            }
            catch (JsonException ex)
            {
                throw new InvalidOperationException("AI provider returned invalid JSON content.", ex);
            }

            if (fields == null)
                throw new InvalidOperationException("AI provider returned empty content.");

            return fields;
        }

        private static bool IsRetryableContentFailure(InvalidOperationException ex) =>
            ex.Message is "AI provider returned empty message content."
                or "AI provider returned invalid JSON content."
                or "AI provider returned empty content.";

        private static string BuildSystemPrompt(IReadOnlyList<string> typeNames) =>
            $$"""
            Extract inspection task fields from English or Chinese. Return json only.
            Fields: addressQuery shortest address clue, never full invented address; scheduledAtIso ISO 8601 with offset or null; typeName the best match for the meaning of the instruction, copied exactly from this list: {{string.Join(", ", typeNames.Select(name => $"\"{name}\""))}}; isBillable true, false, or null; notes extra details or null.
            Use supplied current local time for relative dates. Do not choose property IDs.
            Example json:
            {
              "addressQuery": "811/32",
              "scheduledAtIso": "2026-07-28T15:00:00+12:00",
              "typeName": "Routine",
              "isBillable": null,
              "notes": null
            }
            """;

        private static string ExtractAssistantContent(string responseBody)
        {
            using var doc = JsonDocument.Parse(responseBody);
            var choices = doc.RootElement.GetProperty("choices");
            if (choices.GetArrayLength() == 0)
                throw new InvalidOperationException("AI provider returned no choices.");

            var content = choices[0]
                .GetProperty("message")
                .GetProperty("content")
                .GetString()
                ?? throw new InvalidOperationException("AI provider returned empty message content.");

            if (string.IsNullOrWhiteSpace(content))
                throw new InvalidOperationException("AI provider returned empty message content.");

            return content;
        }
    }
}
