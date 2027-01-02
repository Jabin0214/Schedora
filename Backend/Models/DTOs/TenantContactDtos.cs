namespace InspectionApi.Models.DTOs
{
    public class TenantContactDto
    {
        public int Id { get; set; }
        public int PropertyId { get; set; }
        public string PropertyAddress { get; set; } = string.Empty;
        public string SourceAddress { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string LeaseDateEnded { get; set; } = string.Empty;
        public string ImportedAt { get; set; } = string.Empty;
        public bool IsFormer { get; set; }
        /// <summary>
        /// Tenants of the property's active tenancies. Which of them the contact belongs to is not recorded.
        /// Only filled in the list of all contacts, and not for former tenants.
        /// </summary>
        public List<string> CurrentTenants { get; set; } = new();
    }

    public class TenantContactImportResponseDto
    {
        public int TotalRows { get; set; }
        public int MatchedRows { get; set; }
        public int SkippedRows { get; set; }
        public int ImportedRows { get; set; }
        public int MatchedProperties { get; set; }
        public int UnmatchedRows { get; set; }
        public int ExistingRowsToReplace { get; set; }
        public int UnchangedRows { get; set; }
        public int NewOrChangedRows { get; set; }
        public List<TenantContactImportUnmatchedDto> Unmatched { get; set; } = new();
        /// <summary>Saved contacts of properties that the file lists without any phone or email.</summary>
        public List<TenantContactDto> OldContacts { get; set; } = new();
        public int RemovedOldContacts { get; set; }
    }

    public class TenantContactImportUnmatchedDto
    {
        public string SourceAddress { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string LeaseDateEnded { get; set; } = string.Empty;
    }
}
