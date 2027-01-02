using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/records")]
    [ApiController]
    [Authorize]
    public class RecordsController(IRecordService records) : ControllerBase
    {
        // GET: api/records?query=&category=&buildingId=&propertyId=&tenancyId=&companyWide=&includeArchived=
        [HttpGet]
        public async Task<ActionResult<IReadOnlyList<RecordSummaryDto>>> GetRecords(
            [FromQuery] RecordFilter filter, CancellationToken cancellationToken) =>
            Ok(await records.SearchAsync(filter, cancellationToken));

        // GET: api/records/5
        [HttpGet("{id:int}")]
        public async Task<ActionResult<RecordDto>> GetRecord(int id, CancellationToken cancellationToken) =>
            await records.GetAsync(id, cancellationToken) is { } record ? Ok(record) : RecordNotFound();

        // POST: api/records
        [HttpPost]
        public async Task<ActionResult<RecordDto>> PostRecord([FromBody] RecordInputDto input)
        {
            try
            {
                return Ok(await records.CreateAsync(input));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        // PUT: api/records/5
        [HttpPut("{id:int}")]
        public async Task<ActionResult<RecordDto>> PutRecord(int id, [FromBody] RecordUpdateDto input)
        {
            try
            {
                return await records.UpdateAsync(id, input, input.ExpectedUpdatedAt) is { } record ? Ok(record) : RecordNotFound();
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

        private NotFoundObjectResult RecordNotFound() => NotFound(new { message = "This record does not exist." });
    }
}
