using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class SettingsController : ControllerBase
    {
        private const int MaxExtraRequirementsLength = 4000;

        private readonly AppDbContext _context;

        public SettingsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("ai-inspection-extra-requirements")]
        public async Task<ActionResult<AiInspectionExtraRequirementsDto>> GetAiInspectionExtraRequirements()
        {
            var setting = await _context.SystemSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.Key == SystemSetting.AiInspectionExtraRequirementsKey);

            return Ok(new AiInspectionExtraRequirementsDto { Text = setting?.Value ?? string.Empty });
        }

        [HttpPut("ai-inspection-extra-requirements")]
        public async Task<IActionResult> UpdateAiInspectionExtraRequirements(
            [FromBody] AiInspectionExtraRequirementsDto dto)
        {
            var text = (dto.Text ?? string.Empty).Trim();
            if (text.Length > MaxExtraRequirementsLength)
                return BadRequest(new { message = $"附加要求不能超过 {MaxExtraRequirementsLength} 个字符" });

            var setting = await _context.SystemSettings.FindAsync(SystemSetting.AiInspectionExtraRequirementsKey);
            if (setting == null)
                _context.SystemSettings.Add(new SystemSetting
                {
                    Key = SystemSetting.AiInspectionExtraRequirementsKey,
                    Value = text,
                });
            else
                setting.Value = text;

            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
