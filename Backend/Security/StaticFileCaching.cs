namespace InspectionApi.Security;

public static class StaticFileCaching
{
    /// <summary>
    /// Built assets have a content hash in their name, so they never change. Everything else,
    /// above all index.html, must be checked each time or a browser keeps opening an old build.
    /// </summary>
    public static string GetCacheControl(PathString requestPath) =>
        requestPath.StartsWithSegments("/assets")
            ? "public, max-age=31536000, immutable"
            : "no-cache";

    public static StaticFileOptions CreateOptions() => new()
    {
        OnPrepareResponse = file =>
            file.Context.Response.Headers.CacheControl = GetCacheControl(file.Context.Request.Path),
    };
}
