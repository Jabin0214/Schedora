using System.Globalization;
using InspectionApi.Mcp;
using InspectionApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/property-hub/export")]
    [ApiController]
    [Authorize(AuthenticationSchemes = McpApiKeyAuthenticationHandler.UserOrMcpSchemeName)]
    public class PropertyHubExportController(
        IPropertyHubExportService exports, ILogger<PropertyHubExportController> logger) : ControllerBase
    {
        // GET: api/property-hub/export
        [HttpGet]
        public async Task<FileContentResult> Get(CancellationToken cancellationToken)
        {
            var export = await exports.RunAsync(cancellationToken);
            logger.LogInformation(
                "Property hub export: {Buildings} buildings, {Details} room details, {Tenancies} tenancies, {Records} records and {Documents} documents, {LeftOut} left out",
                export.Buildings, export.PropertyDetails, export.Tenancies, export.Records, export.Documents, export.LeftOut);
            return File(export.Content, "application/json",
                $"property-hub-{export.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}.json");
        }
    }
}
