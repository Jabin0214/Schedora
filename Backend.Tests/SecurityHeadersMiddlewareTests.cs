using InspectionApi.Security;
using Microsoft.AspNetCore.Http;

namespace Backend.Tests;

public class SecurityHeadersMiddlewareTests
{
    [Fact]
    public void Apply_AddsBrowserSecurityHeaders()
    {
        var context = new DefaultHttpContext();

        SecurityHeadersMiddleware.Apply(context);

        Assert.Equal("nosniff", context.Response.Headers["X-Content-Type-Options"]);
        Assert.Equal("DENY", context.Response.Headers["X-Frame-Options"]);
        Assert.Equal("strict-origin-when-cross-origin", context.Response.Headers["Referrer-Policy"]);
        Assert.Equal(
            "camera=(), microphone=(), geolocation=()",
            context.Response.Headers["Permissions-Policy"]);
    }

    [Fact]
    public void Apply_AllowsScriptsFromThisSiteOnly()
    {
        var context = new DefaultHttpContext();

        SecurityHeadersMiddleware.Apply(context);

        var policy = context.Response.Headers["Content-Security-Policy"].ToString();
        Assert.Contains("script-src 'self';", policy);
        Assert.Contains("frame-ancestors 'none'", policy);
    }

    [Theory]
    [InlineData("/api/tenantcontacts", "no-store")]
    [InlineData("/assets/index.js", "")]
    public void Apply_KeepsApiRepliesOutOfCaches(string path, string expected)
    {
        var context = new DefaultHttpContext();
        context.Request.Path = path;

        SecurityHeadersMiddleware.Apply(context);

        Assert.Equal(expected, context.Response.Headers.CacheControl.ToString());
    }
}
