using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api")]
    [ApiController]
    [Authorize]
    public class TenanciesController(ITenancyService tenancies) : ControllerBase
    {
        // GET: api/properties/5/tenancies
        [HttpGet("properties/{propertyId:int}/tenancies")]
        public async Task<ActionResult<IReadOnlyList<TenancyDto>>> GetTenancies(int propertyId, CancellationToken cancellationToken) =>
            await tenancies.GetForPropertyAsync(propertyId, cancellationToken) is { } list
                ? Ok(list)
                : NotFound(new { message = "This property does not exist." });

        // POST: api/properties/5/tenancies
        [HttpPost("properties/{propertyId:int}/tenancies")]
        public async Task<ActionResult<TenancyDto>> PostTenancy(int propertyId, [FromBody] TenancyInputDto input)
        {
            try
            {
                return await tenancies.CreateAsync(propertyId, input) is { } tenancy
                    ? Ok(tenancy)
                    : NotFound(new { message = "This property does not exist." });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        // PUT: api/tenancies/5
        [HttpPut("tenancies/{id:int}")]
        public async Task<ActionResult<TenancyDto>> PutTenancy(int id, [FromBody] TenancyUpdateDto input)
        {
            try
            {
                return await tenancies.UpdateAsync(id, input, input.ExpectedUpdatedAt) is { } tenancy
                    ? Ok(tenancy)
                    : NotFound(new { message = "This tenancy does not exist." });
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

        // GET: api/tenancies/expiring?days=90
        [HttpGet("tenancies/expiring")]
        public async Task<ActionResult<IReadOnlyList<ExpiringTenancyDto>>> GetExpiring(
            [FromQuery] int days = 90, CancellationToken cancellationToken = default)
        {
            if (days is < 0 or > 366)
                return BadRequest(new { message = "days must be between 0 and 366." });
            return Ok(await tenancies.GetExpiringAsync(days, cancellationToken));
        }

        // GET: api/tenancies/unrecorded-renewals
        [HttpGet("tenancies/unrecorded-renewals")]
        public async Task<ActionResult<IReadOnlyList<ExpiringTenancyDto>>> GetUnrecordedRenewals(CancellationToken cancellationToken) =>
            Ok(await tenancies.GetUnrecordedRenewalsAsync(cancellationToken));
    }
}
