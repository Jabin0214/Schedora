using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authorization;

namespace InspectionApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class PropertiesController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly ILogger<PropertiesController> _logger;

        public PropertiesController(AppDbContext context, ILogger<PropertiesController> logger)
        {
            _context = context;
            _logger = logger;
        }

        // GET: api/properties
        [HttpGet]
        public async Task<ActionResult<IEnumerable<PropertyDto>>> GetProperties([FromQuery] bool includeInactive = false)
        {
            var properties = await _context.Properties
                .Where(p => includeInactive || p.IsActive)
                .Include(p => p.TenantContacts)
                .OrderByDescending(p => p.Id)
                .ToListAsync();
            var tenancies = await PropertyHubStore.ActiveTenanciesAsync(_context.Tenancies);
            var buildingNames = await _context.PropertyDetails
                .Where(d => d.Building!.Name != null)
                .Select(d => new { d.PropertyId, d.Building!.Name })
                .ToDictionaryAsync(d => d.PropertyId, d => d.Name);
            var nextVisits = await _context.InspectionTasks
                .Where(t => t.ScheduledAt != null)
                .GroupBy(t => t.PropertyId)
                .Select(g => new { PropertyId = g.Key, ScheduledAt = g.Min(t => t.ScheduledAt) })
                .ToDictionaryAsync(t => t.PropertyId, t => t.ScheduledAt);

            var contactTenancies = (await ContactTenancies().ToListAsync()).ToLookup(t => t.PropertyId);

            return Ok(properties.Select(p =>
            {
                var contact = TenantContactSummaryFormatter.Summarize(p.TenantContacts, contactTenancies[p.Id]);
                return new PropertyDto
                {
                    Id = p.Id,
                    Address = p.Address,
                    OwnerName = p.OwnerName,
                    IsActive = p.IsActive,
                    PropertyCondition = p.PropertyCondition,
                    BillingPolicy = p.BillingPolicy.ToString(),
                    TenantContactCount = contact.Count,
                    TenantContactSummary = contact.Text,
                    LeaseEnds = tenancies[p.Id].Where(t => t.EndDate != null).Select(t => ApiDate.FormatDay(t.EndDate)!).ToList(),
                    ActiveTenancies = tenancies[p.Id].ToList(),
                    BuildingName = buildingNames.GetValueOrDefault(p.Id),
                    NextInspectionAt = nextVisits.GetValueOrDefault(p.Id)?.ToString("O")
                };
            }));
        }

        /// <summary>The tenancies that say whose contact it is.</summary>
        private IQueryable<Tenancy> ContactTenancies() => _context.Tenancies.AsNoTracking()
            .Where(t => _context.TenantContacts.Any(c => c.PropertyId == t.PropertyId && c.TenancyId != null));

        // GET: api/properties/5
        [HttpGet("{id}")]
        public async Task<ActionResult<PropertyDto>> GetProperty(int id)
        {
            var property = await _context.Properties
                .Include(p => p.TenantContacts)
                .Where(p => p.Id == id)
                .FirstOrDefaultAsync();

            if (property == null)
                return NotFound(new { message = $"未找到ID为{id}的物业" });

            var contact = TenantContactSummaryFormatter.Summarize(
                property.TenantContacts, await ContactTenancies().Where(t => t.PropertyId == id).ToListAsync());
            return Ok(new PropertyDto
            {
                Id = property.Id,
                Address = property.Address,
                OwnerName = property.OwnerName,
                IsActive = property.IsActive,
                PropertyCondition = property.PropertyCondition,
                BillingPolicy = property.BillingPolicy.ToString(),
                TenantContactCount = contact.Count,
                TenantContactSummary = contact.Text
            });
        }

        // POST: api/properties
        [HttpPost]
        public async Task<ActionResult<Property>> PostProperty([FromBody] PropertyCreateDto dto)
        {
            if (!Enum.TryParse<BillingPolicy>(dto.BillingPolicy, out var billingPolicy) || !Enum.IsDefined(billingPolicy))
                return BadRequest(new { message = $"无效的计费策略: {dto.BillingPolicy}" });

            if (dto.IsActive && await HasActiveDuplicateAsync(dto.Address))
                return BadRequest(new { message = $"已有相同地址的在管物业: {dto.Address}" });

            var ownerName = CleanOwner(dto.OwnerName);
            var siblings = await FindOwnerProperties(ownerName);
            if (siblings.Count > 0)
            {
                ownerName = siblings[0].OwnerName;
                billingPolicy = siblings.Any(p => p.BillingPolicy == BillingPolicy.SixMonthFree)
                    ? BillingPolicy.SixMonthFree : BillingPolicy.ThreeMonthToggle;
            }
            var property = new Property
            {
                Address = dto.Address.Trim(),
                OwnerName = ownerName,
                IsActive = dto.IsActive,
                PropertyCondition = dto.PropertyCondition,
                BillingPolicy = billingPolicy
            };
            _context.Properties.Add(property);
            await _context.SaveChangesAsync();
            _logger.LogInformation("新增物业成功, ID: {Id}", property.Id);
            return Ok(property);
        }

        // PUT: api/properties/5
        [HttpPut("{id}")]
        public async Task<IActionResult> PutProperty(int id, [FromBody] PropertyUpdateDto dto)
        {
            if (!Enum.TryParse<BillingPolicy>(dto.BillingPolicy, out var billingPolicy) || !Enum.IsDefined(billingPolicy))
                return BadRequest(new { message = $"无效的计费策略: {dto.BillingPolicy}" });

            var existing = await _context.Properties.FindAsync(id);
            if (existing == null)
                return NotFound(new { message = $"未找到ID为{id}的物业" });

            var isActive = dto.IsActive ?? existing.IsActive;
            // Only check what this edit changes, so an existing duplicate can still be edited.
            var addressChanged = TenantContactImportService.NormalizeAddress(existing.Address)
                != TenantContactImportService.NormalizeAddress(dto.Address);
            if (isActive && (addressChanged || !existing.IsActive) && await HasActiveDuplicateAsync(dto.Address, id))
                return BadRequest(new { message = $"已有相同地址的在管物业: {dto.Address}" });

            // Omitted metadata from older clients must not clear owner or reactivate a property.
            var ownerName = CleanOwner(dto.OwnerName ?? existing.OwnerName);
            var ownerChanged = !string.Equals(CleanOwner(existing.OwnerName), ownerName, StringComparison.OrdinalIgnoreCase);
            var siblings = (await FindOwnerProperties(ownerName)).Where(p => p.Id != id).ToList();
            if (siblings.Count > 0)
            {
                ownerName = siblings[0].OwnerName;
                if (ownerChanged || (dto.IsActive == true && !existing.IsActive))
                    billingPolicy = siblings.Any(p => p.BillingPolicy == BillingPolicy.SixMonthFree)
                        ? BillingPolicy.SixMonthFree : BillingPolicy.ThreeMonthToggle;
                else if (existing.IsActive && dto.IsActive != false && existing.BillingPolicy != billingPolicy)
                    foreach (var sibling in siblings) sibling.BillingPolicy = billingPolicy;
            }
            else if (ownerChanged)
                billingPolicy = BillingPolicy.ThreeMonthToggle;
            existing.Address = dto.Address.Trim();
            existing.OwnerName = ownerName;
            existing.IsActive = isActive;
            existing.PropertyCondition = dto.PropertyCondition;
            existing.BillingPolicy = billingPolicy;
            await _context.SaveChangesAsync();
            _logger.LogInformation("更新物业成功, ID: {Id}", id);
            return NoContent();
        }

        // Two active properties with one address make contact import and AI drafts unable to choose.
        private async Task<bool> HasActiveDuplicateAsync(string address, int? exceptId = null)
        {
            var key = TenantContactImportService.NormalizeAddress(address);
            var addresses = await _context.Properties
                .Where(p => p.IsActive && p.Id != exceptId)
                .Select(p => p.Address)
                .ToListAsync();
            return key.Length > 0 && addresses.Any(a => TenantContactImportService.NormalizeAddress(a) == key);
        }

        private static string? CleanOwner(string? value) => string.IsNullOrWhiteSpace(value)
            ? null : System.Text.RegularExpressions.Regex.Replace(value.Trim(), @"\s+", " ");

        private async Task<List<Property>> FindOwnerProperties(string? owner)
        {
            if (owner == null) return new List<Property>();
            var properties = await _context.Properties.Where(p => p.IsActive && p.OwnerName != null).ToListAsync();
            return properties.Where(p => string.Equals(CleanOwner(p.OwnerName), owner, StringComparison.OrdinalIgnoreCase)).ToList();
        }

        // DELETE: api/properties/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteProperty(int id)
        {
            var property = await _context.Properties.FindAsync(id);
            if (property == null)
                return NotFound(new { message = $"未找到ID为{id}的物业" });

            var hasRelated = await _context.InspectionTasks.AnyAsync(t => t.PropertyId == id)
                          || await _context.InspectionRecords.AnyAsync(r => r.PropertyId == id)
                          || await _context.TenantContacts.AnyAsync(c => c.PropertyId == id)
                          || await _context.Tenancies.AnyAsync(t => t.PropertyId == id)
                          || await _context.Records.AnyAsync(r => r.PropertyId == id)
                          || await _context.Documents.AnyAsync(d => d.PropertyId == id);
            if (hasRelated)
                return BadRequest(new { message = "该物业存在关联的任务、记录、租客联系人、租约、备注或文件记录，无法删除" });

            _context.Properties.Remove(property);
            await _context.SaveChangesAsync();
            _logger.LogInformation("删除物业成功, ID: {Id}", id);
            return NoContent();
        }
    }
}
