using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/property-hub")]
    [ApiController]
    [Authorize]
    public class PropertyHubImportController(
        IPropertyHubImportService imports, ILogger<PropertyHubImportController> logger) : ControllerBase
    {
        // POST: api/property-hub/preview
        [HttpPost("preview")]
        [RequestSizeLimit(10_000_000)]
        public Task<ActionResult<PropertyHubImportResultDto>> Preview([FromForm] IFormFile file) => RunAsync(file, save: false);

        // POST: api/property-hub/import
        [HttpPost("import")]
        [RequestSizeLimit(10_000_000)]
        public Task<ActionResult<PropertyHubImportResultDto>> Import([FromForm] IFormFile file) => RunAsync(file, save: true);

        private async Task<ActionResult<PropertyHubImportResultDto>> RunAsync(IFormFile file, bool save)
        {
            await using var stream = file.OpenReadStream();
            try
            {
                var result = await imports.RunAsync(stream, save);
                if (save)
                    logger.LogInformation(
                        "Property hub import: {Buildings} buildings, {Details} room details and {Tenancies} tenancies added, {Problems} problems, {Conflicts} conflicts",
                        result.Buildings.New, result.PropertyDetails.New, result.Tenancies.New, result.Problems.Count, result.Conflicts.Count);
                return Ok(result);
            }
            catch (InvalidDataException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }
    }
}
