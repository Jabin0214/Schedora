using InspectionApi.Services;

namespace Backend.Tests;

public class ReportServiceTests
{
    [Fact]
    public void DatesWithoutTimeAreWholeNewZealandDays()
    {
        // 27 September 2026 is the day New Zealand moves from UTC+12 to UTC+13.
        var (start, end) = ReportService.ToUtcPeriod(new DateTime(2026, 9, 27), new DateTime(2026, 9, 27));

        Assert.Equal(new DateTime(2026, 9, 26, 12, 0, 0), start);
        Assert.Equal(new DateTime(2026, 9, 27, 11, 0, 0).AddTicks(-1), end);
        Assert.Equal(DateTimeKind.Utc, start.Kind);
        Assert.Equal(DateTimeKind.Utc, end.Kind);
    }

    [Fact]
    public void UtcTimesAreKept()
    {
        var start = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = new DateTime(2026, 12, 25, 0, 0, 0, DateTimeKind.Utc);

        Assert.Equal((start, end), ReportService.ToUtcPeriod(start, end));
    }
}
