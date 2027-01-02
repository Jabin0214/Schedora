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
        // GET: api/documents?query=&kind=&buildingId=&propertyId=&tenancyId=
        [HttpGet]
        public async Task<ActionResult<IReadOnlyList<DocumentDto>>> GetDocuments(
            [FromQuery] DocumentFilter filter, CancellationToken cancellationToken) =>
            Ok(await documents.SearchAsync(filter, cancellationToken));
    }
}
