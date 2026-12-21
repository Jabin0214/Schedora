using System.Globalization;

namespace InspectionApi.Services
{
    public sealed class InvalidApiDateException() : ArgumentException("日期格式无效，请使用 ISO 8601 格式");

    /// <summary>Parses ISO 8601 text from API clients into UTC, the only offset Npgsql accepts for timestamptz.</summary>
    public static class ApiDate
    {
        public static DateTimeOffset Parse(string iso) =>
            DateTimeOffset.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var value)
                ? value.ToUniversalTime()
                : throw new InvalidApiDateException();

        public static DateTimeOffset? ParseOptional(string? iso) =>
            string.IsNullOrWhiteSpace(iso) ? null : Parse(iso);
    }
}
