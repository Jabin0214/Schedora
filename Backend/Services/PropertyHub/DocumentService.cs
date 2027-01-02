using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services.PropertyHub
{
    public interface IDocumentService
    {
        /// <summary>The newest first, those without a date last.</summary>
        Task<IReadOnlyList<DocumentDto>> SearchAsync(DocumentFilter filter, CancellationToken cancellationToken = default);
    }

    /// <summary>Reads the catalogue of files. Entries come from the import.</summary>
    public class DocumentService(AppDbContext context) : IDocumentService
    {
        public async Task<IReadOnlyList<DocumentDto>> SearchAsync(DocumentFilter filter, CancellationToken cancellationToken = default)
        {
            var documents = context.Documents.AsNoTracking();
            if (filter.Kind is { } kind) documents = documents.Where(d => d.Kind == kind);
            if (filter.BuildingId is { } buildingId) documents = documents.Where(d => d.BuildingId == buildingId);
            if (filter.PropertyId is { } propertyId)
                documents = documents.Where(d => d.PropertyId == propertyId || d.Tenancy!.PropertyId == propertyId
                    || context.PropertyDetails.Any(p => p.PropertyId == propertyId && p.BuildingId != null && p.BuildingId == d.BuildingId));
            if (filter.TenancyId is { } tenancyId) documents = documents.Where(d => d.TenancyId == tenancyId);

            foreach (var word in PropertyHubStore.Words(filter.Query))
                documents = documents.Where(d => d.Title.ToLower().Contains(word) || d.FilePath.ToLower().Contains(word));

            return await documents
                .OrderByDescending(d => d.DocumentDate != null).ThenByDescending(d => d.DocumentDate).ThenBy(d => d.Title).ThenBy(d => d.Id)
                .Select(d => new DocumentDto
                {
                    Id = d.Id,
                    BuildingId = d.BuildingId,
                    PropertyId = d.PropertyId,
                    TenancyId = d.TenancyId,
                    BelongsTo = d.Building != null ? d.Building.Name ?? d.Building.StreetAddress
                        : d.Property != null ? d.Property.Address : d.Tenancy!.Property!.Address,
                    Kind = d.Kind,
                    Title = d.Title,
                    FilePath = d.FilePath,
                    DocumentDate = d.DocumentDate,
                    Source = d.Source,
                    VerifiedOn = d.VerifiedOn,
                    UpdatedAt = d.UpdatedAt,
                })
                .ToListAsync(cancellationToken);
        }

        internal static string? Check(Document document)
        {
            var links = new object?[] { document.Building ?? (object?)document.BuildingId, document.PropertyId, document.Tenancy ?? (object?)document.TenancyId };
            if (links.Count(link => link != null) != 1) return "It names neither a building nor a property.";
            return PropertyHubStore.IsRelativePath(document.FilePath) ? null : "The path must be relative to the shared folder.";
        }
    }
}
