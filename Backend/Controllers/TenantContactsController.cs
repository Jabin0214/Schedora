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
            var contacts = await _context.TenantContacts
                .AsNoTracking()
                .OrderBy(c => c.Property!.Address)
                .ThenBy(c => c.IsFormer)
                .ThenBy(c => c.Id)
                .Select(c => new TenantContactDto
                {
                    Id = c.Id,
                    PropertyId = c.PropertyId,
                    PropertyAddress = c.Property == null ? string.Empty : c.Property.Address,
                    SourceAddress = c.SourceAddress,
                    Phone = c.Phone,
                    Email = c.Email,
                    LeaseDateEnded = c.LeaseDateEnded,
                    ImportedAt = c.ImportedAt.ToString("O"),
                    IsFormer = c.IsFormer
                })
                .ToListAsync();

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
                        || c.CurrentTenants.Any(names => ContactSearch.NameMatches(names, search)))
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

            var contacts = await _context.TenantContacts
                .Where(c => c.PropertyId == propertyId)
                .Include(c => c.Property)
                .OrderBy(c => c.IsFormer)
                .ThenBy(c => c.Id)
                .Select(c => new TenantContactDto
                {
                    Id = c.Id,
                    PropertyId = c.PropertyId,
                    PropertyAddress = c.Property == null ? string.Empty : c.Property.Address,
                    SourceAddress = c.SourceAddress,
                    Phone = c.Phone,
                    Email = c.Email,
                    LeaseDateEnded = c.LeaseDateEnded,
                    ImportedAt = c.ImportedAt.ToString("O"),
                    IsFormer = c.IsFormer
                })
                .ToListAsync();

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

            return Ok(new TenantContactImportResponseDto
            {
                TotalRows = summary.TotalRows,
                MatchedRows = summary.MatchedRows,
                SkippedRows = summary.SkippedRows,
                ImportedRows = 0,
                OldContacts = await FindOldContacts(preview)
                    .AsNoTracking()
                    .OrderBy(c => c.Property!.Address)
                    .ThenBy(c => c.Id)
                    .Select(c => new TenantContactDto
                    {
                        Id = c.Id,
                        PropertyId = c.PropertyId,
                        PropertyAddress = c.Property == null ? string.Empty : c.Property.Address,
                        SourceAddress = c.SourceAddress,
                        Phone = c.Phone,
                        Email = c.Email,
                        LeaseDateEnded = c.LeaseDateEnded,
                        ImportedAt = c.ImportedAt.ToString("O"),
                        IsFormer = c.IsFormer
                    })
                    .ToListAsync(),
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
