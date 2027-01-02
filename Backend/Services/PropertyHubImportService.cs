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
        /// transaction. Only empty fields are filled; a different saved value is reported and kept, unless it is
        /// among the <paramref name="choices"/> and the record is still as it was in the preview.
        /// </summary>
        /// <exception cref="InvalidDataException">The file as a whole cannot be used.</exception>
        Task<PropertyHubImportResultDto> RunAsync(
            Stream file, bool save, IEnumerable<PropertyHubImportChoiceDto>? choices = null, CancellationToken cancellationToken = default);
    }

    /// <summary>The file format is described in docs/PROPERTY_HUB.md.</summary>
    public class PropertyHubImportService(AppDbContext context, TimeProvider? clock = null) : IPropertyHubImportService
    {
        internal const int SupportedVersion = 1;
        internal const string BuildingList = "buildings", DetailsList = "propertyDetails", TenancyList = "tenancies", RecordList = "records", DocumentList = "documents";
        internal const string FormerPathsKey = "formerPaths";
        /// <summary>In place of the date, for what belongs to a tenancy without a start date.</summary>
        internal const string NoStartDate = "none";

        private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

        private readonly TimeProvider _clock = clock ?? TimeProvider.System;
        private readonly PropertyHubImportResultDto _result = new();
        private ILookup<(string List, int Row, string Field), PropertyHubImportChoiceDto> _choices = null!;

        /// <summary>One entry of a list: the values that say what it belongs to, and the fields to store.</summary>
        private sealed record Row<TInput>(string List, int Number, string? Address, Dictionary<string, string> Keys, TInput Input);

        public async Task<PropertyHubImportResultDto> RunAsync(
            Stream file, bool save, IEnumerable<PropertyHubImportChoiceDto>? choices = null, CancellationToken cancellationToken = default)
        {
            _choices = (save ? choices ?? [] : []).ToLookup(c => (c.List, c.Row, c.Field));
            using var document = await ParseAsync(file, cancellationToken);
            var root = document.RootElement;
            _result.GeneratedOn = Text(root, "generatedOn");
            _result.PalaceListDate = Text(root, "palaceListDate");
            _result.PalaceContactsDate = Text(root, "palaceContactsDate");

            var buildingRows = ReadRows<BuildingInputDto>(root, BuildingList, _result.Buildings, "streetAddress");
            var detailRows = ReadRows<PropertyDetailsInputDto>(root, DetailsList, _result.PropertyDetails, "propertyAddress", "buildingStreetAddress");
            var tenancyRows = ReadRows<TenancyInputDto>(root, TenancyList, _result.Tenancies, "propertyAddress");
            string[] place = ["buildingStreetAddress", "propertyAddress", "tenancySubUnit", "tenancyStartDate"];
            var recordRows = ReadRows<RecordInputDto>(root, RecordList, _result.Records, ["sourceKey", .. place]);
            var documentRows = ReadRows<DocumentInputDto>(root, DocumentList, _result.Documents, ["path", FormerPathsKey, .. place]);

            // Two imports at once would both find the same tenancies missing and add them twice, and a field that
            // someone fills in meanwhile would be overwritten. Others can still read; their changes wait.
            await using var transaction = save && context.Database.IsRelational()
                ? await context.Database.BeginTransactionAsync(cancellationToken) : null;
            if (transaction != null)
                await context.Database.ExecuteSqlRawAsync(
                    @"LOCK TABLE ""Buildings"", ""PropertyDetails"", ""Tenancies"", ""Records"", ""Documents"" IN SHARE ROW EXCLUSIVE MODE", cancellationToken);

            var properties = (await context.Properties.AsNoTracking()
                .Select(p => new Property { Id = p.Id, Address = p.Address, IsActive = p.IsActive })
                .ToListAsync(cancellationToken))
                .ToLookup(p => TenantContactImportService.NormalizeAddress(p.Address));
            var buildings = await context.Buildings.ToDictionaryAsync(b => b.StreetAddressKey, cancellationToken);
            var details = await context.PropertyDetails.ToDictionaryAsync(d => d.PropertyId, cancellationToken);
            var tenancies = await context.Tenancies.ToListAsync(cancellationToken);
            var records = await context.Records.Where(r => r.SourceKey != null).ToDictionaryAsync(r => r.SourceKey!, cancellationToken);
            var documents = await context.Documents.ToDictionaryAsync(d => d.FilePath, cancellationToken);

            ApplyBuildings(buildingRows, buildings);
            ApplyDetails(detailRows, properties, buildings, details);
            ApplyTenancies(tenancyRows, properties, tenancies);
            ApplyPlaced(recordRows, "sourceKey", properties, buildings, tenancies, records, _result.Records, RecordService.Check,
                row => new() { SourceKey = row.Keys["sourceKey"].Trim(), CreatedAt = PropertyHubStore.NextUpdatedAt(_clock, null) });
            ApplyPlaced(WithCurrentPaths(documentRows, documents), "path", properties, buildings, tenancies, documents, _result.Documents, DocumentService.Check,
                row => new() { FilePath = row.Keys["path"].Trim(), FormerPaths = row.Keys.GetValueOrDefault(FormerPathsKey)?.Trim() });

            foreach (var counts in new[] { _result.Buildings, _result.PropertyDetails, _result.Tenancies, _result.Records, _result.Documents })
                counts.Skipped = counts.Total - counts.New - counts.Filled - counts.Unchanged;
            _result.Problems = _result.Problems.OrderBy(p => p.List switch { BuildingList => 0, DetailsList => 1, TenancyList => 2, RecordList => 3, _ => 4 }).ThenBy(p => p.Row).ToList();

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
                if (Apply(row, building, isNew, _result.Buildings) && isNew)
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
                // All buildings are loaded, so this is set whenever there is one.
                var savedBuilding = details.Building;
                var conflict = building != null && savedBuilding != null && building != savedBuilding
                    ? ToConflict(row, details, "buildingStreetAddress", savedBuilding.StreetAddress, building.StreetAddress) : null;
                var isTaken = conflict != null && IsTaken(conflict);
                var isLinked = building != null && savedBuilding == null;
                if (isTaken || isLinked) details.Building = building;

                if (!Apply(row, details, isNew, _result.PropertyDetails, linked: isLinked, taken: isTaken))
                {
                    if (!isNew) details.Building = savedBuilding;
                }
                else if (isTaken) _result.Taken++;
                else if (conflict != null) _result.Conflicts.Add(conflict);
            }
        }

        private void ApplyTenancies(
            List<Row<TenancyInputDto>> rows, ILookup<string, Property> properties, List<Tenancy> all)
        {
            var saved = all.ToLookup(t => t.PropertyId);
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
                var isNew = tenancy == null;
                tenancy ??= new Tenancy { PropertyId = property.Id };
                if (Apply(row, tenancy, isNew, _result.Tenancies, TenancyService.Check) && isNew) all.Add(tenancy);
            }
        }

        private static string SubUnit(string? value) => (value ?? string.Empty).Trim().ToLowerInvariant();

        /// <summary>What a record or document belongs to; nothing for the whole company.</summary>
        private sealed record Link(Building? Building = null, int? PropertyId = null, Tenancy? Tenancy = null);

        private void ApplyPlaced<TInput, TEntity>(
            List<Row<TInput>> rows, string keyName, ILookup<string, Property> properties, Dictionary<string, Building> buildings,
            List<Tenancy> tenancies, Dictionary<string, TEntity> saved, PropertyHubImportCountsDto counts,
            Func<TEntity, string?> check, Func<Row<TInput>, TEntity> create)
            where TInput : IPropertyHubInput where TEntity : class, IPlacedRecord
        {
            var addresses = properties.SelectMany(p => p).ToDictionary(p => p.Id, p => p.Address);
            string Describe(Link link) =>
                link.Building != null ? link.Building.StreetAddress
                : link.PropertyId is { } id ? addresses[id]
                : link.Tenancy is { } t ? string.Join(", ", new[] { addresses[t.PropertyId], t.SubUnit, $"tenancy from {t.StartDate?.ToString("yyyy-MM-dd") ?? "an unknown date"}" }.Where(x => x != null))
                : "The whole company";
            static void Set(TEntity record, Link link)
            {
                (record.Building, record.BuildingId) = (link.Building, link.Building is { Id: > 0 } building ? building.Id : null);
                record.PropertyId = link.PropertyId;
                (record.Tenancy, record.TenancyId) = (link.Tenancy, link.Tenancy is { Id: > 0 } tenancy ? tenancy.Id : null);
            }

            foreach (var row in WithoutDuplicates(rows, r => r.Keys[keyName].Trim()))
            {
                // Without what it names, a record would become one for the whole company.
                if (FindLink(row, properties, buildings, tenancies) is not { } link) continue;

                var key = row.Keys[keyName].Trim();
                var isNew = !saved.TryGetValue(key, out var record);
                record ??= create(row);
                // All buildings and tenancies are loaded, so these are set whenever there is one.
                var savedLink = new Link(record.Building, record.PropertyId, record.Tenancy);
                var conflict = !isNew && link != new Link() && link != savedLink
                    ? ToConflict(row, record, "belongsTo", Describe(savedLink), Describe(link)) : null;
                var isTaken = conflict != null && IsTaken(conflict);
                if (isNew || isTaken) Set(record, link);

                if (!Apply(row, record, isNew, counts, check, taken: isTaken))
                {
                    if (!isNew) Set(record, savedLink);
                }
                else if (isTaken) _result.Taken++;
                else if (conflict != null) _result.Conflicts.Add(conflict);
            }
        }

        /// <summary>
        /// A path that someone has changed since stands for the same document, unless another one is there now.
        /// </summary>
        private List<Row<DocumentInputDto>> WithCurrentPaths(List<Row<DocumentInputDto>> rows, Dictionary<string, Document> saved)
        {
            var moved = saved.Values
                .SelectMany(d => DocumentService.FormerPathsOf(d).Select(path => (Path: path, Document: d)))
                .ToLookup(d => d.Path, d => d.Document);
            var found = new List<Row<DocumentInputDto>>();
            foreach (var row in rows)
            {
                var path = row.Keys["path"].Trim();
                var documents = saved.ContainsKey(path) ? [] : moved[path].ToList();
                if (documents.Count > 1)
                {
                    AddProblem(row, "Several saved files were at this path before. Check by hand.");
                    continue;
                }
                if (documents.Count == 1) row.Keys["path"] = documents[0].FilePath;
                found.Add(row);
            }
            return found;
        }

        /// <summary>Null, with the problem noted, when what the row names cannot be found.</summary>
        private Link? FindLink<TInput>(
            Row<TInput> row, ILookup<string, Property> properties, Dictionary<string, Building> buildings, List<Tenancy> tenancies)
        {
            var (hasBuilding, hasProperty) = (row.Keys.ContainsKey("buildingStreetAddress"), row.Keys.ContainsKey("propertyAddress"));
            var startDate = row.Keys.GetValueOrDefault("tenancyStartDate")?.Trim();
            var subUnit = row.Keys.GetValueOrDefault("tenancySubUnit");
            string? problem = null;
            if (hasBuilding && hasProperty) problem = "It names both a building and a property.";
            else if ((startDate ?? subUnit) != null && !hasProperty) problem = "It names a tenancy without 'propertyAddress'.";
            else if (subUnit != null && startDate == null) problem = $"'tenancyStartDate' is missing. Use '{NoStartDate}' for a tenancy without one.";
            else if (hasBuilding)
            {
                if (buildings.TryGetValue(Key(row, "buildingStreetAddress"), out var building)) return new(Building: building);
                problem = "The building is neither saved nor imported by this file.";
            }
            else if (!hasProperty) return new();
            else if (FindProperty(row, properties) is not { } property) return null;
            else if (startDate == null) return new(PropertyId: property.Id);
            else if (startDate != NoStartDate && !DateOnly.TryParseExact(startDate, "yyyy-MM-dd", out _)) problem = "'tenancyStartDate' has an invalid value.";
            else
            {
                var matches = tenancies.Where(t => t.PropertyId == property.Id && SubUnit(t.SubUnit) == SubUnit(subUnit)
                    && (t.StartDate?.ToString("yyyy-MM-dd") ?? NoStartDate) == startDate).ToList();
                if (matches.Count == 1) return new(Tenancy: matches[0]);
                problem = matches.Count == 0 ? "The tenancy is neither saved nor imported by this file." : "Several saved tenancies fit this one. Check by hand.";
            }
            AddProblem(row, problem);
            return null;
        }

        private Property? FindProperty<TInput>(Row<TInput> row, ILookup<string, Property> properties)
        {
            var matches = properties[Key(row, "propertyAddress")].ToList();
            if (PropertyFor(matches) is { } property) return property;
            AddProblem(row, matches.Count == 0
                ? "No property has exactly this address."
                : "Several properties have this address.");
            return null;
        }

        /// <summary>The one that an address stands for, among the properties that have it; null when that is not clear.</summary>
        internal static Property? PropertyFor(IEnumerable<Property> sameAddress)
        {
            var matches = sameAddress.ToList();
            // A property that came back under management can be listed twice, once as no longer managed.
            if (matches.Count > 1 && matches.Count(p => p.IsActive) == 1) matches.RemoveAll(p => !p.IsActive);
            return matches.Count == 1 ? matches[0] : null;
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

        /// <summary>
        /// Fills the empty fields of one record and replaces the values that were chosen. With a chosen value the
        /// source and the date it was checked come along. False when the result is invalid; the record is then left as it was.
        /// </summary>
        private bool Apply<TInput, TEntity>(
            Row<TInput> row, TEntity entity, bool isNew, PropertyHubImportCountsDto counts,
            Func<TEntity, string?>? check = null, bool linked = false, bool taken = false)
            where TInput : IPropertyHubInput where TEntity : class, IPropertyHubRecord
        {
            var conflicts = new List<(PropertyInfo Property, object InFile, PropertyHubImportConflictDto Dto)>();
            var changed = new List<(PropertyInfo Property, object? Before)>();
            void Set(PropertyInfo property, object value)
            {
                changed.Add((property, property.GetValue(entity)));
                property.SetValue(entity, value);
            }

            var fill = new List<(PropertyInfo Property, object Value)>();
            foreach (var (name, value) in GivenValues(row.Input))
            {
                var property = typeof(TEntity).GetProperty(name)!;
                var saved = property.GetValue(entity);
                if (isNew || saved is null or "") fill.Add((property, value));
                else if (!saved.Equals(value))
                    conflicts.Add((property, value, ToConflict(row, entity, JsonNamingPolicy.CamelCase.ConvertName(name), saved, value)));
            }

            var chosen = conflicts.Where(c => IsTaken(c.Dto)).ToList();
            if (taken || chosen.Count > 0)
                chosen = chosen.Union(conflicts.Where(c => c.Dto.Field is "source" or "verifiedOn")).ToList();
            foreach (var (property, value) in fill) Set(property, value);
            foreach (var (property, value, _) in chosen) Set(property, value);

            if (PropertyHubStore.FindError(entity, check) is { } error)
            {
                if (!isNew) foreach (var (property, before) in changed) property.SetValue(entity, before);
                AddProblem(row, error);
                return false;
            }

            _result.Conflicts.AddRange(conflicts.Except(chosen).Select(c => c.Dto));
            _result.Taken += chosen.Count;
            var isChanged = changed.Count > 0 || linked || taken;
            if (isNew)
            {
                context.Add(entity);
                counts.New++;
            }
            else if (isChanged) counts.Filled++;
            else counts.Unchanged++;
            if (isNew || isChanged) entity.UpdatedAt = PropertyHubStore.NextUpdatedAt(_clock, isNew ? null : entity.UpdatedAt);
            return true;
        }

        /// <summary>Whether this value was chosen in the preview. Not when the record or the file is another one since.</summary>
        private bool IsTaken(PropertyHubImportConflictDto conflict)
        {
            var choices = _choices[(conflict.List, conflict.Row, conflict.Field)].ToList();
            if (choices.Count == 0) return false;
            var isSame = choices.All(c => c.UpdatedAt == conflict.UpdatedAt
                && c.InFile.ValueKind != JsonValueKind.Undefined && JsonElement.DeepEquals(c.InFile, conflict.InFile));
            conflict.ChangedSincePreview = !isSame;
            return isSame;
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
                : new[] { BuildingList, DetailsList, TenancyList, RecordList, DocumentList }
                    .Where(list => root.TryGetProperty(list, out var rows) && rows.ValueKind != JsonValueKind.Array)
                    .Select(list => $"'{list}' must be a list.").FirstOrDefault();
            if (error == null) return document;
            document.Dispose();
            throw new InvalidDataException(error);
        }

        private List<Row<TInput>> ReadRows<TInput>(JsonElement root, string list, PropertyHubImportCountsDto counts, params string[] keyNames)
        {
            var rows = new List<Row<TInput>>();
            var isPlaced = list is RecordList or DocumentList;
            if (!root.TryGetProperty(list, out var items)) return rows;

            // What it belongs to is named by its address; an id means nothing outside this database.
            var fields = typeof(TInput).GetProperties().Select(p => JsonNamingPolicy.CamelCase.ConvertName(p.Name))
                .Where(name => name is not ("buildingId" or "propertyId" or "tenancyId")).ToHashSet();
            foreach (var item in items.EnumerateArray())
            {
                var number = ++counts.Total;
                var row = new Row<TInput>(list, number, item.ValueKind == JsonValueKind.Object ? Text(item, keyNames[0]) : null, new(), default!);
                if (string.IsNullOrWhiteSpace(row.Address) || (!isPlaced && TenantContactImportService.NormalizeAddress(row.Address) == ""))
                {
                    AddProblem(row, $"'{keyNames[0]}' is missing.");
                    continue;
                }

                // A record that loses what it belongs to would count for the whole company.
                if (isPlaced && keyNames.FirstOrDefault(name => item.TryGetProperty(name, out var key)
                        && key.ValueKind is not (JsonValueKind.String or JsonValueKind.Null)) is { } wrong)
                {
                    AddProblem(row, $"'{wrong}' must be a text.");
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

        private static PropertyHubImportConflictDto ToConflict<TInput, TEntity>(
            Row<TInput> row, TEntity entity, string field, object saved, object inFile)
            where TInput : IPropertyHubInput where TEntity : IPropertyHubRecord =>
            new()
            {
                List = row.List,
                Row = row.Number,
                Address = row.Address,
                Field = field,
                Saved = JsonSerializer.SerializeToElement(saved, Json),
                InFile = JsonSerializer.SerializeToElement(inFile, Json),
                SavedSource = entity.Source,
                SavedVerifiedOn = entity.VerifiedOn,
                InFileSource = row.Input.Source.Value,
                InFileVerifiedOn = row.Input.VerifiedOn.Value,
                UpdatedAt = entity.UpdatedAt,
            };
    }
}
