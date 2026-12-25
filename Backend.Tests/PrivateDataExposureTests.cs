using System.Net;
using InspectionApi.Controllers;
using InspectionApi.Security;
using InspectionApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Tests;

public class PrivateDataExposureTests
{
    [Fact]
    public void EveryControllerExceptLoginRequiresAuthorization()
    {
        var open = typeof(AuthController).Assembly.GetTypes()
            .Where(t => t.IsSubclassOf(typeof(ControllerBase)) && t != typeof(AuthController))
            .Where(t => !t.IsDefined(typeof(AuthorizeAttribute), true)
                || t.GetMethods().Any(m => m.IsDefined(typeof(AllowAnonymousAttribute), true)))
            .Select(t => t.Name);

        Assert.Empty(open);
    }

    [Theory]
    [InlineData("127.0.0.1", null, true)]
    [InlineData("::1", null, true)]
    [InlineData("127.0.0.1", "203.0.113.10", false)]
    [InlineData("127.0.0.1", "", false)]
    [InlineData("198.51.100.20", null, false)]
    public void IsFromThisMachine_LeavesOutTunnelVisitors(string remoteIp, string? cloudflareIp, bool expected)
    {
        var context = new DefaultHttpContext();
        context.Connection.RemoteIpAddress = IPAddress.Parse(remoteIp);
        if (cloudflareIp != null)
            context.Request.Headers[LocalRequest.CloudflareClientIpHeader] = cloudflareIp;

        Assert.Equal(expected, LocalRequest.IsFromThisMachine(context));
    }

    [Theory]
    [InlineData("correct horse", true)]
    [InlineData("correct hors", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void CredentialCheck_AcceptsOnlyTheExactText(string? presented, bool expected) =>
        Assert.Equal(expected, CredentialCheck.Matches(presented, "correct horse"));

    [Theory]
    [InlineData("""{"error":{"message":"Insufficient Balance"},"request":"tenant 021 555 000"}""", "Insufficient Balance")]
    [InlineData("""{"echo":"tenant 021 555 000"}""", "no error message (29 characters)")]
    [InlineData("<html>tenant</html>", "no error message (19 characters)")]
    [InlineData("[]", "no error message (2 characters)")]
    public void AiProviderError_LogsOnlyTheProvidersErrorText(string body, string expected) =>
        Assert.Equal(expected, AiProviderError.Describe(body));
}
