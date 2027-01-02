using System.ComponentModel.DataAnnotations;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace InspectionApi.Services.PropertyHub
{
    /// <summary>Saving rules shared by buildings, room details and tenancies.</summary>
    internal static class PropertyHubStore
    {
        public static DateOnly NzToday(TimeProvider clock) =>
            DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), AiTaskDraftService.NzTimeZone).DateTime);

        /// <summary>Active tenancies by property, the first to end first and those without an end date last.</summary>
        public static async Task<ILookup<int, ActiveTenancyDto>> ActiveTenanciesAsync(
            IQueryable<Tenancy> tenancies, CancellationToken cancellationToken = default) =>
            (await tenancies
                .Where(t => t.Status == TenancyStatus.Active)
                .Select(t => new { t.Id, t.PropertyId, t.SubUnit, t.TenantNames, t.EndDate })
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
            var errors = new List<ValidationResult>();
            return Validator.TryValidateObject(entity, new ValidationContext(entity), errors, validateAllProperties: true)
                ? check?.Invoke(entity)
                : errors[0].ErrorMessage;
        }

        /// <summary>
        /// Validates and saves one entity. UpdatedAt only moves when something changed. After a failure the
        /// entity is no longer tracked, so a later save in the same request cannot store the rejected values.
        /// </summary>
        /// <exception cref="ArgumentException">The values are invalid. The message holds no submitted values.</exception>
        public static async Task SaveAsync<T>(
            AppDbContext context, T entity, Action<T> setUpdatedAt, string conflictMessage, Func<T, string?>? check = null,
            CancellationToken cancellationToken = default) where T : class
        {
            var entry = context.Entry(entity);
            var error = FindError(entity, check);
            if (error != null)
            {
                entry.State = EntityState.Detached;
                throw new ArgumentException(error);
            }

            if (entry.State is not (EntityState.Added or EntityState.Modified)) return;
            setUpdatedAt(entity);
            try
            {
                await context.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                // Two requests at once: the other one was first.
                entry.State = EntityState.Detached;
                throw new ArgumentException(conflictMessage);
            }
        }
    }
}
