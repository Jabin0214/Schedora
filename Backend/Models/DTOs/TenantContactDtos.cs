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
        /// Tenants of the property's active tenancies. See Tenant for the one the contact belongs to.
        /// Only filled in the list of all contacts, and not for former tenants.
        /// </summary>
        public List<string> CurrentTenants { get; set; } = new();
        /// <summary>Whose contact this is; null when that is not known.</summary>
        public string? Tenant { get; set; }
        /// <summary>The tenancy the contact belongs to now: after a renewal the new one.</summary>
        public int? TenancyId { get; set; }
        /// <summary>Marked as former, or the tenancy has ended.</summary>
        public bool HasLeft { get; set; }
        /// <summary>As saved. Null when Tenant comes from the tenancy.</summary>
        public string? TenantName { get; set; }
    }

    /// <summary>Whose contact it is. Both null: not known, and an import does not fill it in.</summary>
    public class TenantContactTenantDto
    {
        public int? TenancyId { get; set; }
        public string? TenantName { get; set; }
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
        /// <summary>Rows for which the tenant is known.</summary>
        public int NamedRows { get; set; }
        /// <summary>Saved contacts that lose the tenant a person chose, because no row has the same phone or email.</summary>
        public List<TenantContactDto> LostTenants { get; set; } = new();
    }

    public class TenantContactImportUnmatchedDto
    {
        public string SourceAddress { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string LeaseDateEnded { get; set; } = string.Empty;
    }
}
