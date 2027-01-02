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
        /// <summary>Null when the document does not exist.</summary>
        Task<DocumentDto?> GetAsync(int id, CancellationToken cancellationToken = default);
        /// <summary>Null when the document does not exist.</summary>
        /// <exception cref="ArgumentException">The input is invalid.</exception>
        /// <exception cref="ChangedMeanwhileException">The document does not have the expected UpdatedAt.</exception>
        Task<DocumentDto?> UpdateAsync(int id, DocumentUpdateDto input, CancellationToken cancellationToken = default);
    }

    /// <summary>The catalogue of files. Entries are added by the import, and can be changed and archived here.</summary>
    public class DocumentService(AppDbContext context, TimeProvider? clock = null) : IDocumentService
    {
        private const string DuplicateMessage = "Another entry already has this path.";

        private readonly TimeProvider _clock = clock ?? TimeProvider.System;

        public async Task<IReadOnlyList<DocumentDto>> SearchAsync(DocumentFilter filter, CancellationToken cancellationToken = default)
        {
            var documents = context.Documents.AsNoTracking();
            if (!filter.IncludeArchived) documents = documents.Where(d => !d.IsArchived);
            if (filter.Kind is { } kind) documents = documents.Where(d => d.Kind == kind);
            if (filter.BuildingId is { } buildingId) documents = documents.Where(d => d.BuildingId == buildingId);
            if (filter.PropertyId is { } propertyId)
                documents = documents.Where(d => d.PropertyId == propertyId || d.Tenancy!.PropertyId == propertyId
                    || context.PropertyDetails.Any(p => p.PropertyId == propertyId && p.BuildingId != null && p.BuildingId == d.BuildingId));
            if (filter.TenancyId is { } tenancyId) documents = documents.Where(d => d.TenancyId == tenancyId);

            foreach (var word in PropertyHubStore.Words(filter.Query))
                documents = documents.Where(d => d.Title.ToLower().Contains(word) || d.FilePath.ToLower().Contains(word));

            return await ToDtos(documents
                    .OrderByDescending(d => d.DocumentDate != null).ThenByDescending(d => d.DocumentDate).ThenBy(d => d.Title).ThenBy(d => d.Id))
                .ToListAsync(cancellationToken);
        }

        public Task<DocumentDto?> GetAsync(int id, CancellationToken cancellationToken = default) =>
            ToDtos(context.Documents.AsNoTracking().Where(d => d.Id == id)).FirstOrDefaultAsync(cancellationToken);

        public async Task<DocumentDto?> UpdateAsync(int id, DocumentUpdateDto input, CancellationToken cancellationToken = default)
        {
            var document = await context.Documents.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);
            if (document == null) return null;

            var path = PropertyHubStore.Text(input.FilePath, document.FilePath) ?? string.Empty;
            string? error = null;
            if (path != document.FilePath)
            {
                if (!path.Contains('\0') && await context.Documents.AnyAsync(d => d.Id != id && d.FilePath == path, cancellationToken))
                    error = DuplicateMessage;
                document.FormerPaths = string.Join('\n', FormerPathsOf(document).Where(p => p != path).Append(document.FilePath));
                document.FilePath = path;
            }
            document.Kind = input.Kind.Or(document.Kind);
            document.Title = PropertyHubStore.Text(input.Title, document.Title) ?? string.Empty;
            document.DocumentDate = input.DocumentDate.Or(document.DocumentDate);
            document.Source = PropertyHubStore.Text(input.Source, document.Source);
            document.VerifiedOn = input.VerifiedOn.Or(document.VerifiedOn);
            document.IsArchived = input.IsArchived.Or(document.IsArchived);

            await PropertyHubStore.SaveAsync(context, document, _clock, DuplicateMessage, d => error ?? Check(d), input.ExpectedUpdatedAt, cancellationToken);
            return await GetAsync(id, cancellationToken);
        }

        internal static string[] FormerPathsOf(Document document) =>
            (document.FormerPaths ?? string.Empty).Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        private static IQueryable<DocumentDto> ToDtos(IQueryable<Document> documents) =>
            documents.Select(d => new DocumentDto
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
                IsArchived = d.IsArchived,
                UpdatedAt = d.UpdatedAt,
            });

        internal static string? Check(Document document)
        {
            var links = new object?[] { document.Building ?? (object?)document.BuildingId, document.PropertyId, document.Tenancy ?? (object?)document.TenancyId };
            if (links.Count(link => link != null) != 1) return "It names neither a building nor a property.";
            return !PropertyHubStore.IsRelativePath(document.FilePath) ? "The path must be relative to the shared folder."
                : document.FilePath.AsSpan().ContainsAny('\r', '\n') ? "The path must be on one line." : null;
        }
    }
}
