using System.Globalization;

namespace InspectionApi.Services
{
    public sealed class InvalidApiDateException() : ArgumentException("日期格式无效，请使用 ISO 8601 格式");

    /// <summary>Parses ISO 8601 text from API clients into UTC, the only offset Npgsql accepts for timestamptz.</summary>
    public static class ApiDate
    {
        private const string DayFormat = "yyyy-MM-dd";

        public static DateTimeOffset Parse(string iso) =>
            DateTimeOffset.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var value)
                ? value.ToUniversalTime()
                : throw new InvalidApiDateException();

        public static DateTimeOffset? ParseOptional(string? iso) =>
            string.IsNullOrWhiteSpace(iso) ? null : Parse(iso);

        /// <summary>A calendar day without a time, yyyy-MM-dd.</summary>
        public static DateOnly? ParseOptionalDay(string? day) =>
            string.IsNullOrWhiteSpace(day) ? null
            : DateOnly.TryParseExact(day.Trim(), DayFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out var value) ? value
            : throw new InvalidApiDateException();

        public static string? FormatDay(DateOnly? day) => day?.ToString(DayFormat, CultureInfo.InvariantCulture);
    }
}
