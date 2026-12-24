using InspectionApi.Security;

namespace Backend.Tests;

public class StaticFileCachingTests
{
    [Theory]
    [InlineData("/assets/index-DH1rAGMw.js", "public, max-age=31536000, immutable")]
    [InlineData("/index.html", "no-cache")]
    [InlineData("/tasks", "no-cache")]
    [InlineData("/vite.svg", "no-cache")]
    public void OnlyHashedAssetsAreKept(string path, string expected) =>
        Assert.Equal(expected, StaticFileCaching.GetCacheControl(path));
}
