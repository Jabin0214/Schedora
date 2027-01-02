using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/properties/{propertyId:int}/details")]
    [ApiController]
    [Authorize]
    public class PropertyDetailsController(IPropertyDetailsService propertyDetails) : ControllerBase
    {
        // GET: api/properties/5/details
        [HttpGet]
        public async Task<ActionResult<PropertyDetailsDto>> GetDetails(int propertyId, CancellationToken cancellationToken) =>
            await propertyDetails.GetAsync(propertyId, cancellationToken) is { } details ? Ok(details) : PropertyNotFound();

        // PUT: api/properties/5/details
        [HttpPut]
        public async Task<ActionResult<PropertyDetailsDto>> PutDetails(int propertyId, [FromBody] PropertyDetailsUpdateDto input)
        {
            try
            {
                return await propertyDetails.UpdateAsync(propertyId, input, input.ExpectedUpdatedAt) is { } details ? Ok(details) : PropertyNotFound();
            }
            catch (ChangedMeanwhileException ex)
            {
                return Conflict(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        private NotFoundObjectResult PropertyNotFound() => NotFound(new { message = "This property does not exist." });
    }
}
