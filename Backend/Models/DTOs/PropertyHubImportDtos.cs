using System.Text.Json;

namespace InspectionApi.Models.DTOs
{
    public class PropertyHubImportResultDto
    {
        /// <summary>False for a preview.</summary>
        public bool Saved { get; set; }
        public string? GeneratedOn { get; set; }
        public string? PalaceListDate { get; set; }
        public string? PalaceContactsDate { get; set; }
        public PropertyHubImportCountsDto Buildings { get; set; } = new();
        public PropertyHubImportCountsDto PropertyDetails { get; set; } = new();
        public PropertyHubImportCountsDto Tenancies { get; set; } = new();
        public PropertyHubImportCountsDto Records { get; set; } = new();
        public PropertyHubImportCountsDto Documents { get; set; } = new();
        public List<PropertyHubImportProblemDto> Problems { get; set; } = new();
        /// <summary>Saved values that were replaced because they were chosen.</summary>
        public int Taken { get; set; }
        /// <summary>Values that differ from what is saved. The saved value is kept.</summary>
        public List<PropertyHubImportConflictDto> Conflicts { get; set; } = new();
    }

    /// <summary>Total is the sum of the others.</summary>
    public class PropertyHubImportCountsDto
    {
        public int Total { get; set; }
        public int New { get; set; }
        /// <summary>Saved records that get values for fields that were empty, or the values chosen from the file.</summary>
        public int Filled { get; set; }
        public int Unchanged { get; set; }
        public int Skipped { get; set; }
    }

    public class PropertyHubImportProblemDto
    {
        /// <summary>buildings, propertyDetails, tenancies, records or documents.</summary>
        public string List { get; set; } = string.Empty;
        /// <summary>Position in that list, from 1.</summary>
        public int Row { get; set; }
        public string? Address { get; set; }
        public string Reason { get; set; } = string.Empty;
        /// <summary>True when nothing of this row is imported; false when only the named part is left out.</summary>
        public bool RowSkipped { get; set; }
    }

    public class PropertyHubImportConflictDto
    {
        public string List { get; set; } = string.Empty;
        public int Row { get; set; }
        public string? Address { get; set; }
        public string Field { get; set; } = string.Empty;
        public JsonElement Saved { get; set; }
        public JsonElement InFile { get; set; }
        public string? SavedSource { get; set; }
        public DateOnly? SavedVerifiedOn { get; set; }
        public string? InFileSource { get; set; }
        public DateOnly? InFileVerifiedOn { get; set; }
        /// <summary>Of the saved record.</summary>
        public DateTimeOffset UpdatedAt { get; set; }
        /// <summary>It was chosen, but the record is not as it was in the preview, so the saved value is kept.</summary>
        public bool ChangedSincePreview { get; set; }
    }

    /// <summary>A conflict of the preview for which the value in the file is to be saved.</summary>
    public class PropertyHubImportChoiceDto
    {
        public string List { get; set; } = string.Empty;
        public int Row { get; set; }
        public string Field { get; set; } = string.Empty;
        public JsonElement InFile { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
    }
}
