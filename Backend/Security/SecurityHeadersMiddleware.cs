namespace InspectionApi.Security;

public sealed class SecurityHeadersMiddleware(RequestDelegate next)
{
    // Ant Design writes its styles into <style> tags, so inline styles stay allowed; scripts do not.
    // Anything the site loads from another host (fonts, images, scripts) has to be added here.
    public const string ContentSecurityPolicy =
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; " +
        "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

    public Task InvokeAsync(HttpContext context)
    {
        // Set when the response starts, because the exception handler clears earlier headers.
        context.Response.OnStarting(() =>
        {
            Apply(context);
            return Task.CompletedTask;
        });

        return next(context);
    }

    public static void Apply(HttpContext context)
    {
        var headers = context.Response.Headers;
        headers["X-Content-Type-Options"] = "nosniff";
        headers["X-Frame-Options"] = "DENY";
        headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";

        // Swagger UI needs inline scripts and is only served to this machine.
        var isSwagger = context.Request.Path.StartsWithSegments("/swagger") && LocalRequest.IsFromThisMachine(context);
        if (!isSwagger)
            headers["Content-Security-Policy"] = ContentSecurityPolicy;

        // API replies hold tenant contact details; no browser or proxy should keep a copy.
        if (context.Request.Path.StartsWithSegments("/api"))
            headers.CacheControl = "no-store";
    }
}
