using System.Text.Json;

namespace InspectionApi.Services;

public static class AiProviderError
{
    private const int MaxLength = 200;

    /// <summary>
    /// The provider's own short error text for the log. The rest of the reply is left out,
    /// because it can repeat the notes that were sent.
    /// </summary>
    public static string Describe(string responseBody)
    {
        try
        {
            using var doc = JsonDocument.Parse(responseBody);
            if (doc.RootElement.ValueKind == JsonValueKind.Object
                && doc.RootElement.TryGetProperty("error", out var error)
                && error.ValueKind == JsonValueKind.Object
                && error.TryGetProperty("message", out var message)
                && message.ValueKind == JsonValueKind.String)
            {
                var text = message.GetString()!.ReplaceLineEndings(" ");
                return text.Length <= MaxLength ? text : text[..MaxLength] + "…";
            }
        }
        catch (JsonException)
        {
            // Not JSON, such as a proxy's HTML error page.
        }

        return $"no error message ({responseBody.Length} characters)";
    }
}
