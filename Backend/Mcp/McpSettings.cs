namespace InspectionApi.Mcp;

/// <summary>
/// Settings for the Model Context Protocol endpoint that lets AI assistants
/// (Claude, Cursor, ChatGPT and other MCP clients) read and manage Schedora data.
/// The endpoint is only mapped when <c>Mcp:ApiKey</c> is configured.
/// </summary>
public sealed class McpSettings
{
    public const string SectionName = "Mcp";
    public const int MinimumApiKeyLength = 32;
    public const string DefaultPath = "/mcp";

    public bool Enabled { get; init; }
    public string ApiKey { get; init; } = string.Empty;
    public string Path { get; init; } = DefaultPath;

    public static McpSettings Load(IConfiguration configuration)
    {
        var section = configuration.GetSection(SectionName);
        var apiKey = (section["ApiKey"] ?? string.Empty).Trim();
        var path = string.IsNullOrWhiteSpace(section["Path"]) ? DefaultPath : section["Path"]!.Trim();

        if (!path.StartsWith('/'))
            path = "/" + path;

        if (string.IsNullOrEmpty(apiKey))
            return new McpSettings { Enabled = false, Path = path };

        if (apiKey.Length < MinimumApiKeyLength)
        {
            throw new InvalidOperationException(
                $"Mcp:ApiKey must be at least {MinimumApiKeyLength} characters. Generate one with `openssl rand -hex 32`.");
        }

        return new McpSettings { Enabled = true, ApiKey = apiKey, Path = path };
    }
}
