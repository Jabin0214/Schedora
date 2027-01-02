using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/buildings")]
    [ApiController]
    [Authorize]
    public class BuildingsController(IBuildingService buildings) : ControllerBase
    {
        // GET: api/buildings?query=
        [HttpGet]
        public async Task<ActionResult<IReadOnlyList<BuildingDto>>> GetBuildings(
            [FromQuery] string? query, CancellationToken cancellationToken) =>
            Ok(await buildings.SearchAsync(query, cancellationToken));

        // GET: api/buildings/5
        [HttpGet("{id:int}")]
        public async Task<ActionResult<BuildingWithUnitsDto>> GetBuilding(int id, CancellationToken cancellationToken) =>
            await buildings.GetAsync(id, cancellationToken) is { } building ? Ok(building) : BuildingNotFound();

        // POST: api/buildings
        [HttpPost]
        public async Task<ActionResult<BuildingDto>> PostBuilding([FromBody] BuildingInputDto input)
        {
            try
            {
                return Ok(await buildings.CreateAsync(input));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        // PUT: api/buildings/5
        [HttpPut("{id:int}")]
        public async Task<ActionResult<BuildingDto>> PutBuilding(int id, [FromBody] BuildingUpdateDto input)
        {
            try
            {
                return await buildings.UpdateAsync(id, input, input.ExpectedUpdatedAt) is { } building ? Ok(building) : BuildingNotFound();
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

        private NotFoundObjectResult BuildingNotFound() => NotFound(new { message = "This building does not exist." });
    }
}
