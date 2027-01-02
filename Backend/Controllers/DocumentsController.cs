using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/documents")]
    [ApiController]
    [Authorize]
    public class DocumentsController(IDocumentService documents) : ControllerBase
    {
        // GET: api/documents?query=&kind=&buildingId=&propertyId=&tenancyId=&includeArchived=
        [HttpGet]
        public async Task<ActionResult<IReadOnlyList<DocumentDto>>> GetDocuments(
            [FromQuery] DocumentFilter filter, CancellationToken cancellationToken) =>
            Ok(await documents.SearchAsync(filter, cancellationToken));

        // GET: api/documents/5
        [HttpGet("{id:int}")]
        public async Task<ActionResult<DocumentDto>> GetDocument(int id, CancellationToken cancellationToken) =>
            await documents.GetAsync(id, cancellationToken) is { } document ? Ok(document) : DocumentNotFound();

        // PUT: api/documents/5
        [HttpPut("{id:int}")]
        public async Task<ActionResult<DocumentDto>> PutDocument(int id, [FromBody] DocumentUpdateDto input)
        {
            try
            {
                return await documents.UpdateAsync(id, input) is { } document ? Ok(document) : DocumentNotFound();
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

        private NotFoundObjectResult DocumentNotFound() => NotFound(new { message = "This file entry does not exist." });
    }
}
