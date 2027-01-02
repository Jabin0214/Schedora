using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services.PropertyHub
{
    public interface IRecordService
    {
        /// <summary>Titles and snippets, ordered; with a query, those with a word in the title come first.</summary>
        Task<IReadOnlyList<RecordSummaryDto>> SearchAsync(RecordFilter filter, CancellationToken cancellationToken = default);
        /// <summary>Null when the record does not exist.</summary>
        Task<RecordDto?> GetAsync(int id, CancellationToken cancellationToken = default);
        /// <exception cref="ArgumentException">The input is invalid.</exception>
        Task<RecordDto> CreateAsync(RecordInputDto input, CancellationToken cancellationToken = default);
        /// <summary>Null when the record does not exist.</summary>
        /// <exception cref="ArgumentException">The input is invalid.</exception>
        /// <exception cref="ChangedMeanwhileException">The record does not have the expected UpdatedAt.</exception>
        Task<RecordDto?> UpdateAsync(int id, RecordInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt = default,
            CancellationToken cancellationToken = default);
    }

    public class RecordService(AppDbContext context, TimeProvider? clock = null) : IRecordService
    {
        private const int MaxBodyLength = 100_000, SnippetLength = 200;
        private const string DuplicateMessage = "Another record already has this source key.";

        private readonly TimeProvider _clock = clock ?? TimeProvider.System;

        public async Task<IReadOnlyList<RecordSummaryDto>> SearchAsync(RecordFilter filter, CancellationToken cancellationToken = default)
        {
            var records = context.Records.AsNoTracking();
            if (!filter.IncludeArchived) records = records.Where(r => !r.IsArchived);
            if (filter.CompanyWide) records = records.Where(r => r.BuildingId == null && r.PropertyId == null && r.TenancyId == null);
            if (filter.BuildingId is { } buildingId) records = records.Where(r => r.BuildingId == buildingId);
            if (filter.PropertyId is { } propertyId)
                records = records.Where(r => r.PropertyId == propertyId || r.Tenancy!.PropertyId == propertyId
                    || context.PropertyDetails.Any(d => d.PropertyId == propertyId && d.BuildingId != null && d.BuildingId == r.BuildingId));
            if (filter.TenancyId is { } tenancyId) records = records.Where(r => r.TenancyId == tenancyId);
            if (filter.Category is { } category) records = records.Where(r => r.Category == category);

            // Every word has to be somewhere. A null character would fail in the database, and is in no text.
            var words = (filter.Query ?? string.Empty).ToLower().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
            if (words.Any(w => w.Contains('\0'))) return [];
            foreach (var word in words)
            {
                var categories = Enum.GetValues<RecordCategory>().Where(c => c.ToString().Contains(word, StringComparison.OrdinalIgnoreCase))
                    .Select(c => (RecordCategory?)c).ToList();
                records = records.Where(r => r.Title.ToLower().Contains(word) || r.Body.ToLower().Contains(word) || categories.Contains(r.Category));
            }

            var found = await records
                .Select(r => new
                {
                    Summary = new RecordSummaryDto
                    {
                        Id = r.Id,
                        BuildingId = r.BuildingId,
                        PropertyId = r.PropertyId,
                        TenancyId = r.TenancyId,
                        BelongsTo = r.Building != null ? r.Building.Name ?? r.Building.StreetAddress
                            : r.Property != null ? r.Property.Address
                            : r.Tenancy != null ? r.Tenancy.Property!.Address : null,
                        Category = r.Category,
                        Title = r.Title,
                        VerifiedOn = r.VerifiedOn,
                        IsArchived = r.IsArchived,
                        UpdatedAt = r.UpdatedAt,
                    },
                    // The whole text is only needed to find the words in it.
                    Text = words.Length > 0 || r.Body.Length <= SnippetLength * 2 ? r.Body : r.Body.Substring(0, SnippetLength * 2),
                })
                .ToListAsync(cancellationToken);
            foreach (var record in found) record.Summary.Snippet = Snippet(record.Text, words);
            return found
                .Select(r => r.Summary)
                .OrderBy(r => words.Length > 0 && !words.Any(w => r.Title.Contains(w, StringComparison.OrdinalIgnoreCase)))
                .ThenBy(r => r.Category == null)
                .ThenBy(r => r.Category)
                .ThenBy(r => r.Title, StringComparer.OrdinalIgnoreCase)
                .ThenBy(r => r.Id)
                .ToList();
        }

        public async Task<RecordDto?> GetAsync(int id, CancellationToken cancellationToken = default)
        {
            var record = await context.Records.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id, cancellationToken);
            return record == null ? null : ToDto(record);
        }

        public async Task<RecordDto> CreateAsync(RecordInputDto input, CancellationToken cancellationToken = default)
        {
            var record = new Record { CreatedAt = PropertyHubStore.NextUpdatedAt(_clock, null) };
            context.Records.Add(record);
            return await ApplyAndSaveAsync(record, input, default, cancellationToken);
        }

        public async Task<RecordDto?> UpdateAsync(
            int id, RecordInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt = default, CancellationToken cancellationToken = default)
        {
            var record = await context.Records.FirstOrDefaultAsync(r => r.Id == id, cancellationToken);
            return record == null ? null : await ApplyAndSaveAsync(record, input, expectedUpdatedAt, cancellationToken);
        }

        private async Task<RecordDto> ApplyAndSaveAsync(
            Record record, RecordInputDto input, Optional<DateTimeOffset?> expectedUpdatedAt, CancellationToken cancellationToken)
        {
            // Everything is read before the record is touched, so a refused input leaves nothing behind.
            var sourceKey = PropertyHubStore.Text(input.SourceKey, record.SourceKey) ?? NewSourceKey();
            var error = input.BuildingId.Value is { } buildingId && !await context.Buildings.AnyAsync(b => b.Id == buildingId, cancellationToken)
                    ? "This building does not exist."
                : input.PropertyId.Value is { } propertyId && !await context.Properties.AnyAsync(p => p.Id == propertyId, cancellationToken)
                    ? "This property does not exist."
                : input.TenancyId.Value is { } tenancyId && !await context.Tenancies.AnyAsync(t => t.Id == tenancyId, cancellationToken)
                    ? "This tenancy does not exist."
                : sourceKey != record.SourceKey && !sourceKey.Contains('\0')
                  && await context.Records.AnyAsync(r => r.Id != record.Id && r.SourceKey == sourceKey, cancellationToken)
                    ? DuplicateMessage : null;

            record.BuildingId = input.BuildingId.Or(record.BuildingId);
            record.PropertyId = input.PropertyId.Or(record.PropertyId);
            record.TenancyId = input.TenancyId.Or(record.TenancyId);
            record.Category = input.Category.Or(record.Category);
            record.Title = PropertyHubStore.Text(input.Title, record.Title) ?? string.Empty;
            record.Body = PropertyHubStore.Text(input.Body, record.Body) ?? string.Empty;
            record.Source = PropertyHubStore.Text(input.Source, record.Source);
            record.SourceKey = sourceKey;
            record.VerifiedOn = input.VerifiedOn.Or(record.VerifiedOn);
            record.IsArchived = input.IsArchived.Or(record.IsArchived);

            await PropertyHubStore.SaveAsync(context, record, _clock, DuplicateMessage, r => error ?? Check(r), expectedUpdatedAt, cancellationToken);
            return ToDto(record);
        }

        /// <summary>For a record written here. With a key of its own it is recognised when an export is imported again.</summary>
        private static string NewSourceKey() => $"schedora:{Guid.NewGuid():N}";

        internal static string? Check(Record record)
        {
            var links = new object?[] { record.Building ?? (object?)record.BuildingId, record.PropertyId, record.Tenancy ?? (object?)record.TenancyId };
            if (links.Count(link => link != null) > 1) return "A record can belong to one building, property or tenancy, not to several.";
            return record.Body.Length > MaxBodyLength ? $"The text can have at most {MaxBodyLength} characters." : null;
        }

        /// <summary>The part around the first word that was found, or else the beginning.</summary>
        internal static string Snippet(string text, string[] words)
        {
            var found = words.Select(w => text.IndexOf(w, StringComparison.OrdinalIgnoreCase)).Where(i => i >= 0).DefaultIfEmpty(0).Min();
            var start = Math.Max(0, found - SnippetLength / 4);
            // Not between the two halves of one character.
            if (start > 0 && char.IsLowSurrogate(text[start])) start--;
            var end = Math.Min(text.Length, start + SnippetLength);
            if (end < text.Length && char.IsLowSurrogate(text[end])) end--;
            var part = string.Join(' ', text[start..end].Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
            return $"{(start > 0 ? "…" : "")}{part}{(end < text.Length ? "…" : "")}";
        }

        private static RecordDto ToDto(Record record) => new()
        {
            Id = record.Id,
            BuildingId = record.BuildingId,
            PropertyId = record.PropertyId,
            TenancyId = record.TenancyId,
            Category = record.Category,
            Title = record.Title,
            Body = record.Body,
            Source = record.Source,
            SourceKey = record.SourceKey,
            VerifiedOn = record.VerifiedOn,
            IsArchived = record.IsArchived,
            CreatedAt = record.CreatedAt,
            UpdatedAt = record.UpdatedAt,
        };
    }
}
