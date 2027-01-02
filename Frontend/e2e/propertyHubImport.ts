// The answer of the property hub import, which has no page and so no type in src.
interface Counts { total: number; new: number; filled: number; unchanged: number; skipped: number }

export interface PropertyHubImportResult {
  saved: boolean;
  buildings: Counts;
  propertyDetails: Counts;
  tenancies: Counts;
  problems: { list: string; row: number; address: string | null; reason: string; rowSkipped: boolean }[];
  conflicts: { list: string; row: number; address: string | null; field: string; saved: unknown; inFile: unknown }[];
}
