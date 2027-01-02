using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace InspectionApi.Controllers
{
    [Route("api/today")]
    [ApiController]
    [Authorize]
    public class TodayController(ITodayService today) : ControllerBase
    {
        // GET: api/today
        [HttpGet]
        public async Task<ActionResult<TodayDto>> Get(CancellationToken cancellationToken) => Ok(await today.GetAsync(cancellationToken));
    }
}
