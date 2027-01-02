using System.Text.Json;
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
        // choices: a JSON list of conflicts from the preview for which the value in the file is saved.
        [HttpPost("import")]
        [RequestSizeLimit(10_000_000)]
        public Task<ActionResult<PropertyHubImportResultDto>> Import([FromForm] IFormFile file, [FromForm] string? choices = null) =>
            RunAsync(file, save: true, choices);

        private async Task<ActionResult<PropertyHubImportResultDto>> RunAsync(IFormFile file, bool save, string? choices = null)
        {
            List<PropertyHubImportChoiceDto> chosen = [];
            if (!string.IsNullOrWhiteSpace(choices))
            {
                try
                {
                    chosen = JsonSerializer.Deserialize<List<PropertyHubImportChoiceDto?>>(choices, JsonSerializerOptions.Web)?.OfType<PropertyHubImportChoiceDto>().ToList() ?? [];
                }
                catch (JsonException)
                {
                    return BadRequest(new { message = "The chosen values could not be read." });
                }
            }

            await using var stream = file.OpenReadStream();
            try
            {
                var result = await imports.RunAsync(stream, save, chosen);
                if (save)
                    logger.LogInformation(
                        "Property hub import: {Buildings} buildings, {Details} room details, {Tenancies} tenancies, {Records} records and {Documents} documents added, {Taken} values replaced, {Problems} problems, {Conflicts} conflicts",
                        result.Buildings.New, result.PropertyDetails.New, result.Tenancies.New, result.Records.New, result.Documents.New, result.Taken, result.Problems.Count, result.Conflicts.Count);
                return Ok(result);
            }
            catch (InvalidDataException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }
    }
}
