using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace InspectionApi.Security;

public static class LoginRateLimitPolicy
{
    public const string Name = "login";

    public static RateLimitPartition<string> CreatePartition(HttpContext context) =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: GetPartitionKey(context),
            factory: _ => CreateOptions());

    public static FixedWindowRateLimiterOptions CreateOptions() => new()
    {
        PermitLimit = 5,
        Window = TimeSpan.FromMinutes(1),
        QueueLimit = 0,
        AutoReplenishment = true,
    };

    public static string GetPartitionKey(HttpContext context)
    {
        var remoteIp = context.Connection.RemoteIpAddress;

        // The production Cloudflare Tunnel connects to Kestrel from loopback. Trust
        // its client-IP header only on that local hop so public callers cannot spoof it.
        if (remoteIp is not null
            && IPAddress.IsLoopback(remoteIp)
            && context.Request.Headers.TryGetValue(LocalRequest.CloudflareClientIpHeader, out var forwardedValue)
            && IPAddress.TryParse(forwardedValue.ToString(), out var forwardedIp))
        {
            return ToPartitionKey(forwardedIp);
        }

        return remoteIp is null ? "unknown" : ToPartitionKey(remoteIp);
    }

    // One IPv6 connection usually owns a whole /64, so counting single addresses would give
    // the same caller an unlimited number of attempts.
    private static string ToPartitionKey(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
            return address.MapToIPv4().ToString();
        if (address.AddressFamily != AddressFamily.InterNetworkV6 || IPAddress.IsLoopback(address))
            return address.ToString();

        var bytes = address.GetAddressBytes();
        Array.Clear(bytes, 8, 8);
        return $"{new IPAddress(bytes)}/64";
    }
}
