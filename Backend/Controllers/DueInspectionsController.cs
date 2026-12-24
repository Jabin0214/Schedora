using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class DueInspectionsController : ControllerBase
    {
        private readonly IDueInspectionService _dueInspections;

        public DueInspectionsController(IDueInspectionService dueInspections)
        {
            _dueInspections = dueInspections;
        }

        // GET: api/dueinspections?withinDays=30
        [HttpGet]
        public async Task<ActionResult<IReadOnlyList<DueInspectionDto>>> GetDueInspections(
            [FromQuery] int withinDays = 30,
            CancellationToken cancellationToken = default)
        {
            if (withinDays is < 0 or > 366)
                return BadRequest(new { message = "withinDays 必须在 0 到 366 之间" });
            return Ok(await _dueInspections.GetDueInspectionsAsync(withinDays, cancellationToken));
        }
    }
}
