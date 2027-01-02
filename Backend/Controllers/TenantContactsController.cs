using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services;
using InspectionApi.Services.PropertyHub;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class TenantContactsController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly ILogger<TenantContactsController> _logger;

        public TenantContactsController(AppDbContext context, ILogger<TenantContactsController> logger)
        {
            _context = context;
            _logger = logger;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<TenantContactDto>>> GetTenantContacts([FromQuery] string? search)
        {
            var contacts = await ToDtosAsync(_context.TenantContacts
                .OrderBy(c => c.Property!.Address)
                .ThenBy(c => c.IsFormer)
                .ThenBy(c => c.Id));

            var tenancies = await PropertyHubStore.ActiveTenanciesAsync(_context.Tenancies);
            foreach (var contact in contacts.Where(c => !c.IsFormer))
                contact.CurrentTenants = tenancies[contact.PropertyId].Where(t => t.TenantNames != null).Select(t => t.TenantNames!).ToList();

            if (!string.IsNullOrWhiteSpace(search))
            {
                contacts = contacts
                    .Where(c => ContactSearch.AddressMatches(c.PropertyAddress, search)
                        || ContactSearch.AddressMatches(c.SourceAddress, search)
                        || ContactSearch.PhoneMatches(c.Phone, search)
                        || ContactSearch.Contains(c.Email, search)
                        // The number of someone who has left is no answer to a name.
                        || (!c.HasLeft && c.CurrentTenants.Append(c.Tenant ?? string.Empty).Any(names => ContactSearch.NameMatches(names, search))))
                    .ToList();
            }

            return Ok(contacts);
        }

        [HttpGet("property/{propertyId:int}")]
        public async Task<ActionResult<IEnumerable<TenantContactDto>>> GetTenantContactsForProperty(int propertyId)
        {
            var exists = await _context.Properties.AnyAsync(p => p.Id == propertyId);
            if (!exists)
                return NotFound(new { message = $"未找到ID为{propertyId}的物业" });

            var contacts = await ToDtosAsync(_context.TenantContacts
                .Where(c => c.PropertyId == propertyId)
                .OrderBy(c => c.IsFormer)
                .ThenBy(c => c.Id));

            return Ok(contacts);
        }

        [HttpPost("import")]
        [RequestSizeLimit(5_000_000)]
        public async Task<ActionResult<TenantContactImportResponseDto>> ImportTenantContacts(
            [FromForm] IFormFile file,
            [FromForm] List<int>? removeContactIds = null)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "请选择要导入的CSV文件" });

            if (!file.FileName.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "只支持CSV文件" });

            var properties = await _context.Properties.AsNoTracking().ToListAsync();
            await using var stream = file.OpenReadStream();
            TenantContactImportPreview preview;
            try
            {
                preview = await TenantContactImportService.PreviewImportAsync(stream, properties);
            }
            catch (InvalidDataException ex)
            {
                return BadRequest(new { message = ex.Message });
            }

            var propertyIds = preview.MatchedContacts.Select(c => c.PropertyId).Distinct().ToList();
            var existingContacts = await _context.TenantContacts
                .Where(c => propertyIds.Contains(c.PropertyId) && !c.IsFormer)
                .ToListAsync();
            var summary = TenantContactImportService.BuildSummary(preview, existingContacts);
            var tenancies = await _context.Tenancies.AsNoTracking().Where(t => propertyIds.Contains(t.PropertyId)).ToListAsync();
            ContactTenants.Assign(preview.MatchedContacts, existingContacts, tenancies);
            if (propertyIds.Count > 0)
            {
                _context.TenantContacts.RemoveRange(existingContacts);
            }

            // Only contacts the user ticked, and only while this file still calls them old.
            var oldContacts = await FindOldContacts(preview)
                .Where(c => removeContactIds != null && removeContactIds.Contains(c.Id))
                .ToListAsync();
            _context.TenantContacts.RemoveRange(oldContacts);

            var importedAt = DateTimeOffset.UtcNow;
            var contacts = preview.MatchedContacts.Select(c => new TenantContact
            {
                PropertyId = c.PropertyId,
                SourceAddress = c.SourceAddress,
                Phone = c.Phone,
                Email = c.Email,
                LeaseDateEnded = c.LeaseDateEnded,
                TenantName = c.TenantName,
                TenancyId = c.TenancyId,
                IsTenantChosen = c.IsTenantChosen,
                ImportedAt = importedAt
            }).ToList();

            _context.TenantContacts.AddRange(contacts);
            await _context.SaveChangesAsync();

            _logger.LogInformation("Imported {Count} tenant contacts across {Properties} properties, removed {Removed} old contacts", contacts.Count, propertyIds.Count, oldContacts.Count);

            return Ok(new TenantContactImportResponseDto
            {
                TotalRows = summary.TotalRows,
                MatchedRows = summary.MatchedRows,
                SkippedRows = summary.SkippedRows,
                ImportedRows = contacts.Count,
                RemovedOldContacts = oldContacts.Count,
                NamedRows = CountNamed(preview, tenancies),
                MatchedProperties = summary.MatchedProperties,
                UnmatchedRows = summary.UnmatchedRows,
                ExistingRowsToReplace = summary.ExistingRowsToReplace,
                UnchangedRows = summary.UnchangedRows,
                NewOrChangedRows = summary.NewOrChangedRows,
                Unmatched = summary.Unmatched
                    .Select(r => new TenantContactImportUnmatchedDto
                    {
                        SourceAddress = r.SourceAddress,
                        Phone = r.Phone,
                        Email = r.Email,
                        LeaseDateEnded = r.LeaseDateEnded
                    })
                    .ToList()
            });
        }

        /// <summary>Says whose contact it is. An import keeps this as long as the file has the same phone or email.</summary>
        [HttpPut("{id:int}/tenant")]
        public async Task<ActionResult<TenantContactDto>> UpdateTenant(int id, TenantContactTenantDto input)
        {
            var contact = await _context.TenantContacts.FindAsync(id);
            if (contact == null)
                return NotFound(new { message = "This contact is no longer saved; an import may have replaced it. Refresh and try again." });
            if (input.TenancyId != null && !await _context.Tenancies.AnyAsync(t => t.Id == input.TenancyId && t.PropertyId == contact.PropertyId))
                return BadRequest(new { message = "The tenancy is not one of this property." });

            contact.TenancyId = input.TenancyId;
            contact.TenantName = string.IsNullOrWhiteSpace(input.TenantName) ? null : input.TenantName.Trim();
            contact.IsTenantChosen = true;
            if (PropertyHubStore.FindError(contact) is { } error)
                return BadRequest(new { message = error });
            await _context.SaveChangesAsync();
            return Ok((await ToDtosAsync(_context.TenantContacts.Where(c => c.Id == id)))[0]);
        }

        private async Task<List<TenantContactDto>> ToDtosAsync(IQueryable<TenantContact> query)
        {
            var contacts = await query.AsNoTracking().Include(c => c.Property).ToListAsync();
            var tenancies = (await _context.Tenancies
                    .AsNoTracking()
                    .Where(t => query.Any(c => c.PropertyId == t.PropertyId && c.TenancyId != null))
                    .ToListAsync())
                .ToLookup(t => t.PropertyId);
            return contacts.Select(c =>
            {
                var tenant = ContactTenants.Resolve(c, tenancies[c.PropertyId]);
                return new TenantContactDto
                {
                    Id = c.Id,
                    PropertyId = c.PropertyId,
                    PropertyAddress = c.Property?.Address ?? string.Empty,
                    SourceAddress = c.SourceAddress,
                    Phone = c.Phone,
                    Email = c.Email,
                    LeaseDateEnded = c.LeaseDateEnded,
                    ImportedAt = c.ImportedAt.ToString("O"),
                    IsFormer = c.IsFormer,
                    Tenant = tenant.Name,
                    TenancyId = tenant.TenancyId,
                    HasLeft = tenant.HasLeft,
                    TenantName = c.TenantName
                };
            }).ToList();
        }

        private static int CountNamed(TenantContactImportPreview preview, IReadOnlyCollection<Tenancy> tenancies) =>
            preview.MatchedContacts.Count(c => c.TenantName != null || tenancies.Any(t => t.Id == c.TenancyId && t.TenantNames != null));

        private IQueryable<TenantContact> FindOldContacts(TenantContactImportPreview preview)
        {
            var propertyIds = preview.PropertyIdsWithoutContacts.ToList();
            return _context.TenantContacts.Where(c => propertyIds.Contains(c.PropertyId) && !c.IsFormer);
        }

        [HttpPost("preview")]
        [RequestSizeLimit(5_000_000)]
        public async Task<ActionResult<TenantContactImportResponseDto>> PreviewTenantContacts([FromForm] IFormFile file)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "请选择要校对的CSV文件" });

            if (!file.FileName.EndsWith(".csv", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "只支持CSV文件" });

            var properties = await _context.Properties.AsNoTracking().ToListAsync();
            await using var stream = file.OpenReadStream();
            TenantContactImportPreview preview;
            try
            {
                preview = await TenantContactImportService.PreviewImportAsync(stream, properties);
            }
            catch (InvalidDataException ex)
            {
                return BadRequest(new { message = ex.Message });
            }

            var propertyIds = preview.MatchedContacts.Select(c => c.PropertyId).Distinct().ToList();
            var existingContacts = await _context.TenantContacts
                .Where(c => propertyIds.Contains(c.PropertyId) && !c.IsFormer)
                .AsNoTracking()
                .ToListAsync();
            var summary = TenantContactImportService.BuildSummary(preview, existingContacts);
            var tenancies = await _context.Tenancies.AsNoTracking().Where(t => propertyIds.Contains(t.PropertyId)).ToListAsync();
            var lostIds = ContactTenants.Assign(preview.MatchedContacts, existingContacts, tenancies).Select(c => c.Id).ToList();

            return Ok(new TenantContactImportResponseDto
            {
                TotalRows = summary.TotalRows,
                MatchedRows = summary.MatchedRows,
                SkippedRows = summary.SkippedRows,
                ImportedRows = 0,
                OldContacts = await ToDtosAsync(FindOldContacts(preview)
                    .OrderBy(c => c.Property!.Address)
                    .ThenBy(c => c.Id)),
                NamedRows = CountNamed(preview, tenancies),
                LostTenants = await ToDtosAsync(_context.TenantContacts
                    .Where(c => lostIds.Contains(c.Id))
                    .OrderBy(c => c.Property!.Address)
                    .ThenBy(c => c.Id)),
                MatchedProperties = summary.MatchedProperties,
                UnmatchedRows = summary.UnmatchedRows,
                ExistingRowsToReplace = summary.ExistingRowsToReplace,
                UnchangedRows = summary.UnchangedRows,
                NewOrChangedRows = summary.NewOrChangedRows,
                Unmatched = summary.Unmatched
                    .Select(r => new TenantContactImportUnmatchedDto
                    {
                        SourceAddress = r.SourceAddress,
                        Phone = r.Phone,
                        Email = r.Email,
                        LeaseDateEnded = r.LeaseDateEnded
                    })
                    .ToList()
            });
        }
    }
}
