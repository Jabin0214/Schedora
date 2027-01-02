using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/missing-info")]
    [ApiController]
    [Authorize]
    public class MissingInfoController(IMissingInfoService missingInfo) : ControllerBase
    {
        // GET: api/missing-info
        [HttpGet]
        public async Task<ActionResult<IReadOnlyList<MissingInfoDto>>> Get(CancellationToken cancellationToken) =>
            Ok(await missingInfo.GetAsync(cancellationToken));
    }
}
