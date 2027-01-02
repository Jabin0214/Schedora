using System.ComponentModel.DataAnnotations;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace InspectionApi.Services.PropertyHub
{
    /// <summary>The record is not as the caller last saw it. Nothing was saved.</summary>
    public class ChangedMeanwhileException()
        : Exception("Not saved: someone else has changed this meanwhile. Check what is saved now and try again.");

    /// <summary>Saving rules shared by buildings, room details and tenancies.</summary>
    internal static class PropertyHubStore
    {
        public static DateOnly NzToday(TimeProvider clock) =>
            DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), AiTaskDraftService.NzTimeZone).DateTime);

        /// <summary>The words of a search, in lower case. A null character would fail in the database, and is in no text.</summary>
        internal static string[] Words(string? query) =>
            (query ?? string.Empty).Replace('\0', ' ').ToLower().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);

        internal static bool IsRelativePath(string path) =>
            path.Length > 0 && path[0] is not ('/' or '\\' or '~') && !path.Contains(':') && !path.Split('/', '\\').Contains("..");

        /// <summary>Active tenancies by property, the first to end first and those without an end date last. A periodic one has none.</summary>
        public static async Task<ILookup<int, ActiveTenancyDto>> ActiveTenanciesAsync(
            IQueryable<Tenancy> tenancies, CancellationToken cancellationToken = default) =>
            (await tenancies
                .Where(t => t.Status == TenancyStatus.Active)
                .Select(t => new { t.Id, t.PropertyId, t.SubUnit, t.TenantNames, EndDate = t.IsPeriodic == true ? null : t.EndDate })
                .ToListAsync(cancellationToken))
            .OrderBy(t => t.EndDate ?? DateOnly.MaxValue)
            .ThenBy(t => t.Id)
            .ToLookup(t => t.PropertyId, t => new ActiveTenancyDto { SubUnit = t.SubUnit, TenantNames = t.TenantNames, EndDate = t.EndDate });

        /// <summary>The saved text when the field was left out; otherwise the trimmed input, with blank text as null.</summary>
        public static string? Text(Optional<string?> input, string? current) =>
            !input.HasValue ? current : string.IsNullOrWhiteSpace(input.Value) ? null : input.Value.Trim();

        /// <summary>What is wrong with the values, without repeating them; null when they can be saved.</summary>
        public static string? FindError<T>(T entity, Func<T, string?>? check = null) where T : class
        {
            // PostgreSQL cannot store this character.
            if (typeof(T).GetProperties().Any(p => p.PropertyType == typeof(string) && ((string?)p.GetValue(entity))?.Contains('\0') == true))
                return "Text cannot contain a null character.";
            var errors = new List<ValidationResult>();
            return Validator.TryValidateObject(entity, new ValidationContext(entity), errors, validateAllProperties: true)
                ? check?.Invoke(entity)
                : errors[0].ErrorMessage;
        }

        /// <summary>
        /// Validates and saves one entity. UpdatedAt only moves when something changed. After a failure the
        /// entity is no longer tracked, so a later save in the same request cannot store the rejected values.
        /// </summary>
        /// <param name="expectedUpdatedAt">When given, nothing is saved unless the record still has this UpdatedAt; null for no record yet.</param>
        /// <exception cref="ArgumentException">The values are invalid. The message holds no submitted values.</exception>
        /// <exception cref="ChangedMeanwhileException">The record does not have the expected UpdatedAt.</exception>
        public static async Task SaveAsync<T>(
            AppDbContext context, T entity, TimeProvider clock, string conflictMessage, Func<T, string?>? check = null,
            Optional<DateTimeOffset?> expectedUpdatedAt = default, CancellationToken cancellationToken = default)
            where T : class, IPropertyHubRecord
        {
            var entry = context.Entry(entity);
            var isNew = entry.State == EntityState.Added;
            var token = entry.Property<DateTimeOffset>(nameof(IPropertyHubRecord.UpdatedAt));
            if (expectedUpdatedAt.HasValue && expectedUpdatedAt.Value != (isNew ? null : token.OriginalValue))
                throw Reject(new ChangedMeanwhileException());
            if (FindError(entity, check) is { } error)
                throw Reject(new ArgumentException(error));

            if (entry.State is not (EntityState.Added or EntityState.Modified)) return;
            entity.UpdatedAt = NextUpdatedAt(clock, isNew ? null : token.OriginalValue);
            while (true)
            {
                try
                {
                    // UpdatedAt is a concurrency token: the same UPDATE that stores the values also compares it.
                    await context.SaveChangesAsync(cancellationToken);
                    return;
                }
                catch (DbUpdateConcurrencyException)
                {
                    if (expectedUpdatedAt.HasValue) throw Reject(new ChangedMeanwhileException());
                    // Without an expectation the last one wins, and only the fields changed here are written.
                    var saved = await entry.GetDatabaseValuesAsync(cancellationToken);
                    if (saved == null) throw;
                    token.OriginalValue = saved.GetValue<DateTimeOffset>(nameof(IPropertyHubRecord.UpdatedAt));
                    entity.UpdatedAt = NextUpdatedAt(clock, token.OriginalValue);
                }
                catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
                {
                    // Two requests at once: the other one was first.
                    throw Reject(isNew && expectedUpdatedAt.HasValue ? new ChangedMeanwhileException() : new ArgumentException(conflictMessage));
                }
            }

            Exception Reject(Exception exception)
            {
                entry.State = EntityState.Detached;
                return exception;
            }
        }

        /// <summary>Now, in the microseconds that the database keeps, and always later than before.</summary>
        internal static DateTimeOffset NextUpdatedAt(TimeProvider clock, DateTimeOffset? previous)
        {
            var now = clock.GetUtcNow();
            now = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
            return now > previous || previous == null ? now : previous.Value.AddMicroseconds(1);
        }
    }
}
