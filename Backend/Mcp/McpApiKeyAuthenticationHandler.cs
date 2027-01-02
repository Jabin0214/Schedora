using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace InspectionApi.Mcp;

/// <summary>
/// Authenticates MCP clients with a long-lived API key, sent either as
/// <c>Authorization: Bearer &lt;key&gt;</c> or <c>X-Api-Key: &lt;key&gt;</c>.
/// The browser app keeps using short-lived JWTs; this scheme guards the MCP endpoint and the export.
/// </summary>
public sealed class McpApiKeyAuthenticationHandler : AuthenticationHandler<AuthenticationSchemeOptions>
{
    public const string SchemeName = "McpApiKey";
    public const string PolicyName = "McpClient";
    /// <summary>A signed-in user, or a program with the MCP key.</summary>
    public const string UserOrMcpSchemeName = "UserOrMcp";
    public const string ApiKeyHeader = "X-Api-Key";

    private readonly McpSettings _settings;

    public McpApiKeyAuthenticationHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder,
        McpSettings settings)
        : base(options, logger, encoder)
    {
        _settings = settings;
    }

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!_settings.Enabled)
            return Task.FromResult(AuthenticateResult.Fail("MCP access is not configured."));

        var presented = ReadPresentedKey(Request);
        if (presented is null)
            return Task.FromResult(AuthenticateResult.NoResult());

        if (!KeysMatch(presented, _settings.ApiKey))
        {
            Logger.LogWarning("Rejected MCP request with an invalid API key from {RemoteIp}",
                Context.Connection.RemoteIpAddress);
            return Task.FromResult(AuthenticateResult.Fail("Invalid API key."));
        }

        var identity = new ClaimsIdentity(
            new[] { new Claim(ClaimTypes.Name, "mcp-client"), new Claim("auth_method", "mcp_api_key") },
            SchemeName);
        var ticket = new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName);
        return Task.FromResult(AuthenticateResult.Success(ticket));
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status401Unauthorized;
        Response.Headers.WWWAuthenticate = "Bearer realm=\"schedora-mcp\"";
        return Task.CompletedTask;
    }

    public static string? ReadPresentedKey(HttpRequest request)
    {
        var header = request.Headers.Authorization.ToString();
        if (header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            var token = header["Bearer ".Length..].Trim();
            if (token.Length > 0)
                return token;
        }

        var apiKey = request.Headers[ApiKeyHeader].ToString().Trim();
        return apiKey.Length > 0 ? apiKey : null;
    }

    public static bool KeysMatch(string presented, string expected)
    {
        // Hash both sides so the comparison is fixed-time regardless of length.
        var presentedHash = SHA256.HashData(Encoding.UTF8.GetBytes(presented));
        var expectedHash = SHA256.HashData(Encoding.UTF8.GetBytes(expected));
        return CryptographicOperations.FixedTimeEquals(presentedHash, expectedHash);
    }
}
