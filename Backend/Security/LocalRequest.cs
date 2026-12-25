using System.Net;

namespace InspectionApi.Security;

public static class LocalRequest
{
    public const string CloudflareClientIpHeader = "CF-Connecting-IP";

    /// <summary>
    /// True only for a browser on this machine. Visitors who come through the Cloudflare Tunnel
    /// also connect from loopback, but Cloudflare always adds its client-IP header.
    /// </summary>
    public static bool IsFromThisMachine(HttpContext context) =>
        context.Connection.RemoteIpAddress is { } ip
        && IPAddress.IsLoopback(ip)
        && !context.Request.Headers.ContainsKey(CloudflareClientIpHeader);
}
