using InspectionApi.Services;

namespace Backend.Tests;

public class ApiDateTests
{
    [Theory]
    [InlineData("2026-12-22T15:00:00+13:00")]
    [InlineData("2026-12-22T02:00:00.000Z")]
    [InlineData("2026-12-22T02:00")]
    public void ParseReturnsUtc(string iso)
    {
        var value = ApiDate.Parse(iso);

        Assert.Equal(TimeSpan.Zero, value.Offset);
        Assert.Equal(new DateTime(2026, 12, 22, 2, 0, 0), value.DateTime);
    }

    [Fact]
    public void ParseRejectsUnreadableText()
    {
        Assert.Throws<InvalidApiDateException>(() => ApiDate.Parse("tomorrow"));
        Assert.Null(ApiDate.ParseOptional(" "));
    }
}
