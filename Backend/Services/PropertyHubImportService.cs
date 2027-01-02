using System.Reflection;
using System.Text.Json;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using InspectionApi.Services.PropertyHub;
using Microsoft.EntityFrameworkCore;

namespace InspectionApi.Services
{
    public interface IPropertyHubImportService
    {
        /// <summary>
        /// Compares the file with what is saved and, when <paramref name="save"/> is true, stores the result in one
        /// transaction. Only empty fields are filled; a different saved value is reported and kept.
        /// </summary>
        /// <exception cref="InvalidDataException">The file as a whole cannot be used.</exception>
        Task<PropertyHubImportResultDto> RunAsync(Stream file, bool save, CancellationToken cancellationToken = default);
    }

    /// <summary>The file format is described in docs/PROPERTY_HUB.md.</summary>
    public class PropertyHubImportService(AppDbContext context, TimeProvider? clock = null) : IPropertyHubImportService
    {
        private const int SupportedVersion = 1;
        private const string BuildingList = "buildings", DetailsList = "propertyDetails", TenancyList = "tenancies";

        private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

        private readonly TimeProvider _clock = clock ?? TimeProvider.System;
        private readonly PropertyHubImportResultDto _result = new();

        /// <summary>One entry of a list: the values that say what it belongs to, and the fields to store.</summary>
        private sealed record Row<TInput>(string List, int Number, string? Address, Dictionary<string, string> Keys, TInput Input);

        public async Task<PropertyHubImportResultDto> RunAsync(Stream file, bool save, CancellationToken cancellationToken = default)
        {
            using var document = await ParseAsync(file, cancellationToken);
            var root = document.RootElement;
            _result.GeneratedOn = Text(root, "generatedOn");
            _result.PalaceListDate = Text(root, "palaceListDate");
            _result.PalaceContactsDate = Text(root, "palaceContactsDate");

            var buildingRows = ReadRows<BuildingInputDto>(root, BuildingList, _result.Buildings, "streetAddress");
            var detailRows = ReadRows<PropertyDetailsInputDto>(root, DetailsList, _result.PropertyDetails, "propertyAddress", "buildingStreetAddress");
            var tenancyRows = ReadRows<TenancyInputDto>(root, TenancyList, _result.Tenancies, "propertyAddress");

            // Two imports at once would both find the same tenancies missing and add them twice, and a field that
            // someone fills in meanwhile would be overwritten. Others can still read; their changes wait.
            await using var transaction = save && context.Database.IsRelational()
                ? await context.Database.BeginTransactionAsync(cancellationToken) : null;
            if (transaction != null)
                await context.Database.ExecuteSqlRawAsync(
                    @"LOCK TABLE ""Buildings"", ""PropertyDetails"", ""Tenancies"" IN SHARE ROW EXCLUSIVE MODE", cancellationToken);

            var properties = (await context.Properties.AsNoTracking()
                .Select(p => new Property { Id = p.Id, Address = p.Address, IsActive = p.IsActive })
                .ToListAsync(cancellationToken))
                .ToLookup(p => TenantContactImportService.NormalizeAddress(p.Address));
            var buildings = await context.Buildings.ToDictionaryAsync(b => b.StreetAddressKey, cancellationToken);
            var details = await context.PropertyDetails.ToDictionaryAsync(d => d.PropertyId, cancellationToken);
            var tenancies = (await context.Tenancies.ToListAsync(cancellationToken)).ToLookup(t => t.PropertyId);

            ApplyBuildings(buildingRows, buildings);
            ApplyDetails(detailRows, properties, buildings, details);
            ApplyTenancies(tenancyRows, properties, tenancies);

            foreach (var counts in new[] { _result.Buildings, _result.PropertyDetails, _result.Tenancies })
                counts.Skipped = counts.Total - counts.New - counts.Filled - counts.Unchanged;
            _result.Problems = _result.Problems.OrderBy(p => p.List switch { BuildingList => 0, DetailsList => 1, _ => 2 }).ThenBy(p => p.Row).ToList();

            // Either everything is stored or nothing.
            if (save) await context.SaveChangesAsync(cancellationToken);
            else context.ChangeTracker.Clear();
            if (transaction != null) await transaction.CommitAsync(cancellationToken);
            _result.Saved = save;
            return _result;
        }

        // ─── Matching ───────────────────────────────────────────────

        private void ApplyBuildings(List<Row<BuildingInputDto>> rows, Dictionary<string, Building> saved)
        {
            foreach (var row in WithoutDuplicates(rows, r => Key(r, "streetAddress")))
            {
                saved.TryGetValue(Key(row, "streetAddress"), out var building);
                var isNew = building == null;
                building ??= new Building { StreetAddress = row.Keys["streetAddress"].Trim() };
                if (Apply(row, building, isNew, _result.Buildings, b => b.UpdatedAt = _clock.GetUtcNow()) && isNew)
                    saved.Add(building.StreetAddressKey, building);
            }
        }

        private void ApplyDetails(
            List<Row<PropertyDetailsInputDto>> rows, ILookup<string, Property> properties,
            Dictionary<string, Building> buildings, Dictionary<int, PropertyDetails> saved)
        {
            foreach (var row in WithoutDuplicates(rows, r => Key(r, "propertyAddress")))
            {
                if (FindProperty(row, properties) is not { } property) continue;

                Building? building = null;
                if (Key(row, "buildingStreetAddress") is { Length: > 0 } buildingKey && !buildings.TryGetValue(buildingKey, out building))
                    AddProblem(row, "The building is neither saved nor imported by this file. The other fields are imported.", rowSkipped: false);

                var isNew = !saved.TryGetValue(property.Id, out var details);
                details ??= new PropertyDetails { PropertyId = property.Id };
                var hasBuilding = details.BuildingId != null;
                if (building != null && !hasBuilding)
                    details.Building = building;
                else if (building != null && building.Id != details.BuildingId)
                    AddConflict(row, "buildingStreetAddress",
                        buildings.Values.First(b => b.Id == details.BuildingId).StreetAddress, building.StreetAddress);

                if (!Apply(row, details, isNew, _result.PropertyDetails, d => d.UpdatedAt = _clock.GetUtcNow(),
                        linked: building != null && !hasBuilding) && !isNew && !hasBuilding)
                    details.Building = null;
            }
        }

        private void ApplyTenancies(
            List<Row<TenancyInputDto>> rows, ILookup<string, Property> properties, ILookup<int, Tenancy> saved)
        {
            static string SubUnit(string? value) => (value ?? string.Empty).Trim().ToLowerInvariant();
            string RowKey(Row<TenancyInputDto> r) =>
                $"{Key(r, "propertyAddress")}|{SubUnit(r.Input.SubUnit.Value)}|{r.Input.StartDate.Value:yyyy-MM-dd}";

            foreach (var row in WithoutDuplicates(rows, RowKey))
            {
                if (FindProperty(row, properties) is not { } property) continue;

                var startDate = row.Input.StartDate.Value;
                var sameUnit = saved[property.Id].Where(t => SubUnit(t.SubUnit) == SubUnit(row.Input.SubUnit.Value)).ToList();
                var matches = sameUnit.Where(t => t.StartDate == startDate).ToList();
                if (matches.Count > 1)
                {
                    AddProblem(row, "Several saved tenancies fit this one. Check by hand.");
                    continue;
                }
                // Without a start date it could be any of the saved ones.
                if (matches.Count == 0 && sameUnit.Count > 0 && startDate == null)
                {
                    AddProblem(row, "There is no start date, and this property already has other tenancies. Check by hand.");
                    continue;
                }

                var tenancy = matches.SingleOrDefault();
                Apply(row, tenancy ?? new Tenancy { PropertyId = property.Id }, tenancy == null, _result.Tenancies,
                    t => t.UpdatedAt = _clock.GetUtcNow(), TenancyService.Check);
            }
        }

        private Property? FindProperty<TInput>(Row<TInput> row, ILookup<string, Property> properties)
        {
            var matches = properties[Key(row, "propertyAddress")].ToList();
            // A property that came back under management can be listed twice, once as no longer managed.
            if (matches.Count > 1 && matches.Count(p => p.IsActive) == 1) matches.RemoveAll(p => !p.IsActive);
            if (matches.Count == 1) return matches[0];
            AddProblem(row, matches.Count == 0
                ? "No property has exactly this address."
                : "Several properties have this address.");
            return null;
        }

        /// <summary>Entries that name the same thing are all left out, because nothing says which one is right.</summary>
        private IEnumerable<Row<TInput>> WithoutDuplicates<TInput>(List<Row<TInput>> rows, Func<Row<TInput>, string> key)
        {
            foreach (var group in rows.GroupBy(key))
            {
                if (group.Count() == 1) yield return group.Single();
                else foreach (var row in group)
                    AddProblem(row, $"Listed more than once in this file: rows {string.Join(", ", group.Select(r => r.Number))}.");
            }
        }

        // ─── Filling ────────────────────────────────────────────────

        /// <summary>Fills the empty fields of one record. False when the result is invalid; the record is then left as it was.</summary>
        private bool Apply<TInput, TEntity>(
            Row<TInput> row, TEntity entity, bool isNew, PropertyHubImportCountsDto counts, Action<TEntity> setUpdatedAt,
            Func<TEntity, string?>? check = null, bool linked = false) where TEntity : class
        {
            var conflicts = new List<(string Field, object Saved, object InFile)>();
            var filled = new List<PropertyInfo>();
            foreach (var (name, value) in GivenValues(row.Input))
            {
                var property = typeof(TEntity).GetProperty(name)!;
                var saved = property.GetValue(entity);
                if (isNew || saved is null or "")
                {
                    property.SetValue(entity, value);
                    filled.Add(property);
                }
                else if (!saved.Equals(value))
                    conflicts.Add((JsonNamingPolicy.CamelCase.ConvertName(name), saved, value));
            }

            if (PropertyHubStore.FindError(entity, check) is { } error)
            {
                if (!isNew) foreach (var property in filled) property.SetValue(entity, null);
                AddProblem(row, error);
                return false;
            }

            foreach (var (field, saved, inFile) in conflicts) AddConflict(row, field, saved, inFile);
            if (isNew)
            {
                context.Add(entity);
                counts.New++;
            }
            else if (filled.Count > 0 || linked) counts.Filled++;
            else counts.Unchanged++;
            if (isNew || filled.Count > 0 || linked) setUpdatedAt(entity);
            return true;
        }

        private static IEnumerable<(string Name, object Value)> GivenValues<TInput>(TInput input)
        {
            foreach (var property in typeof(TInput).GetProperties())
            {
                var optional = property.GetValue(input)!;
                var value = optional.GetType().GetProperty(nameof(Optional<object>.Value))!.GetValue(optional);
                if (!(bool)optional.GetType().GetProperty(nameof(Optional<object>.HasValue))!.GetValue(optional)!) continue;
                // Line breaks inside a text stay as they are.
                if (value is string text) value = text.Trim();
                if (value is not (null or "")) yield return (property.Name, value);
            }
        }

        // ─── Reading ────────────────────────────────────────────────

        private static async Task<JsonDocument> ParseAsync(Stream file, CancellationToken cancellationToken)
        {
            JsonDocument document;
            try
            {
                document = await JsonDocument.ParseAsync(file, cancellationToken: cancellationToken);
            }
            catch (JsonException)
            {
                throw new InvalidDataException("This is not a valid JSON file.");
            }

            var root = document.RootElement;
            var error = root.ValueKind != JsonValueKind.Object ? "This is not a property hub file."
                : !root.TryGetProperty("version", out var version) ? "The file has no version."
                : version.ValueKind != JsonValueKind.Number || !version.TryGetInt32(out var number) || number != SupportedVersion
                    ? $"This file has another version. Only version {SupportedVersion} can be imported."
                : new[] { BuildingList, DetailsList, TenancyList }
                    .Where(list => root.TryGetProperty(list, out var rows) && rows.ValueKind != JsonValueKind.Array)
                    .Select(list => $"'{list}' must be a list.").FirstOrDefault();
            if (error == null) return document;
            document.Dispose();
            throw new InvalidDataException(error);
        }

        private List<Row<TInput>> ReadRows<TInput>(JsonElement root, string list, PropertyHubImportCountsDto counts, params string[] keyNames)
        {
            var rows = new List<Row<TInput>>();
            if (!root.TryGetProperty(list, out var items)) return rows;

            // The building is named by its address; its id means nothing outside this database.
            var fields = typeof(TInput).GetProperties().Select(p => JsonNamingPolicy.CamelCase.ConvertName(p.Name))
                .Where(name => name != "buildingId").ToHashSet();
            foreach (var item in items.EnumerateArray())
            {
                var number = ++counts.Total;
                var row = new Row<TInput>(list, number, item.ValueKind == JsonValueKind.Object ? Text(item, keyNames[0]) : null, new(), default!);
                if (string.IsNullOrEmpty(TenantContactImportService.NormalizeAddress(row.Address ?? string.Empty)))
                {
                    AddProblem(row, $"'{keyNames[0]}' is missing.");
                    continue;
                }

                var values = new Dictionary<string, JsonElement>();
                foreach (var property in item.EnumerateObject().Where(p => p.Value.ValueKind != JsonValueKind.Null))
                {
                    if (keyNames.Contains(property.Name))
                    {
                        if (property.Value.ValueKind == JsonValueKind.String) row.Keys[property.Name] = property.Value.GetString()!;
                        else AddProblem(row, $"'{property.Name}' must be a text.", rowSkipped: false);
                    }
                    else if (fields.Contains(property.Name)) values[property.Name] = property.Value;
                    else AddProblem(row, $"'{property.Name}' is not a known field and is left out.", rowSkipped: false);
                }

                try
                {
                    rows.Add(row with { Input = JsonSerializer.SerializeToElement(values).Deserialize<TInput>(Json)! });
                }
                catch (JsonException ex)
                {
                    AddProblem(row, $"'{ex.Path?.TrimStart('$', '.')}' has an invalid value.");
                }
            }
            return rows;
        }

        private static string? Text(JsonElement item, string name) =>
            item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

        private static string Key<TInput>(Row<TInput> row, string name) =>
            TenantContactImportService.NormalizeAddress(row.Keys.GetValueOrDefault(name, string.Empty));

        private void AddProblem<TInput>(Row<TInput> row, string reason, bool rowSkipped = true) =>
            _result.Problems.Add(new() { List = row.List, Row = row.Number, Address = row.Address, Reason = reason, RowSkipped = rowSkipped });

        private void AddConflict<TInput>(Row<TInput> row, string field, object saved, object inFile) =>
            _result.Conflicts.Add(new()
            {
                List = row.List,
                Row = row.Number,
                Address = row.Address,
                Field = field,
                Saved = JsonSerializer.SerializeToElement(saved, Json),
                InFile = JsonSerializer.SerializeToElement(inFile, Json),
            });
    }
}
