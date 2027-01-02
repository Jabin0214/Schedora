// Mirrors Backend/Models/DTOs/PropertyHubDtos.cs. Dates are yyyy-MM-dd, updatedAt is a full timestamp.
// See docs/PROPERTY_HUB.md.

import type { InspectionTaskDto } from './api';

export type UnitType = 'Room' | 'Carpark' | 'Storage';
export type TenancyStatus = 'Draft' | 'Active' | 'Renewed' | 'Ended';
export type RenewalStatus = 'NotAsked' | 'Waiting' | 'Renewing' | 'NotRenewing';

interface BuildingFields {
  name: string | null;
  streetAddress: string;
  suburb: string | null;
  postcode: string | null;
  bodyCorporateNumber: string | null;
  managerName: string | null;
  managerPhone: string | null;
  managerEmail: string | null;
  coldWater: string | null;
  hotWater: string | null;
  power: string | null;
  internet: string | null;
  paymentReferenceCode: string | null;
  accessNotes: string | null;
  notes: string | null;
  source: string | null;
  verifiedOn: string | null;
  /** Names of fields that are empty on purpose, separated by commas. */
  notApplicable: string | null;
}

export interface Building extends BuildingFields {
  id: number;
  updatedAt: string;
  unitCount: number;
}

export interface BuildingUnit {
  propertyId: number;
  propertyAddress: string;
  isActive: boolean;
  unitNumber: string | null;
  unitType: UnitType;
  activeTenancies: ActiveTenancy[];
}

/** What lists show of an active tenancy. The first to end comes first, those without an end date last. */
export interface ActiveTenancy {
  subUnit: string | null;
  tenantNames: string | null;
  endDate: string | null;
}

export interface BuildingWithUnits extends Building {
  units: BuildingUnit[];
}

interface PropertyDetailsFields {
  buildingId: number | null;
  unitNumber: string | null;
  unitType: UnitType;
  dwellingType: string | null;
  bedrooms: number | null;
  maxPersons: number | null;
  doorKeys: string | null;
  accessTag: string | null;
  letterbox: string | null;
  carpark: string | null;
  carparkRemote: string | null;
  chattels: string | null;
  utilityOverrides: string | null;
  paymentReference: string | null;
  source: string | null;
  verifiedOn: string | null;
  /** Names of fields that are empty on purpose, separated by commas. */
  notApplicable: string | null;
}

/** `updatedAt` is null when nothing has been recorded for the property yet. */
export interface PropertyDetails extends PropertyDetailsFields {
  propertyId: number;
  updatedAt: string | null;
  building: Building | null;
}

interface TenancyFields {
  subUnit: string | null;
  tenantNames: string | null;
  startDate: string | null;
  endDate: string | null;
  /** Goes on without an end date. Null when nobody has said so. */
  isPeriodic: boolean | null;
  weeks: number | null;
  weeklyRent: number | null;
  bond: number | null;
  rentInAdvance: number | null;
  status: TenancyStatus;
  renewalStatus: RenewalStatus;
  documentPath: string | null;
  notes: string | null;
  source: string | null;
  verifiedOn: string | null;
  /** Names of fields that are empty on purpose, separated by commas. */
  notApplicable: string | null;
}

export interface Tenancy extends TenancyFields {
  id: number;
  propertyId: number;
  updatedAt: string;
}

export interface ExpiringTenancy extends Tenancy {
  propertyAddress: string;
  /** Days from today in New Zealand until endDate; negative once it has passed. */
  daysLeft: number;
  /** Start of the active tenancy that follows, when it is recorded already. */
  nextTenancyStart: string | null;
}

// In a request, a field that is left out keeps its saved value and null clears it.
export type BuildingUpdate = Partial<BuildingFields>;
export type BuildingCreate = BuildingUpdate & Pick<BuildingFields, 'streetAddress'>;
export type PropertyDetailsUpdate = Partial<PropertyDetailsFields>;
/** For both creating and updating. */
export type TenancyInput = Partial<TenancyFields>;

/** A record of a managed property with important fields that are empty. */
export interface MissingInfo {
  kind: 'Building' | 'Property' | 'Tenancy';
  /** Of the building, property or tenancy, by kind. */
  id: number;
  propertyId: number | null;
  /** The address, or the name of the building. */
  title: string;
  detail: string | null;
  missing: string[];
  /** Empty too, but marked as not applicable. */
  notApplicable: string[];
  updatedAt: string | null;
}

/** What needs attention today. A part that could not be loaded is null. */
export interface Today {
  /** Open visits up to the end of today, the earliest first. */
  inspections: InspectionTaskDto[] | null;
  /** Routine inspections that are due, without a task. */
  dueInspections: number | null;
  /** They end within 35 days or have passed their end date. */
  endingTenancies: ExpiringTenancy[] | null;
  unrecordedRenewals: ExpiringTenancy[] | null;
  /** Records with important fields that are empty. */
  missingInfo: number | null;
}

export type RecordCategory = 'Rules' | 'Notes' | 'Payment' | 'History' | 'Utilities' | 'Condition' | 'Tenancy' | 'Access';

/** What a note or rule belongs to: at most one is set, none means the whole company. */
export interface RecordLink {
  buildingId: number | null;
  propertyId: number | null;
  tenancyId: number | null;
}

interface RecordFields extends RecordLink {
  category: RecordCategory | null;
  title: string;
  /** Markdown. */
  body: string;
  source: string | null;
  verifiedOn: string | null;
  isArchived: boolean;
}

/** A note or rule. */
export interface HubRecord extends RecordFields {
  id: number;
  sourceKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HubRecordSummary extends Omit<RecordFields, 'body' | 'source'> {
  id: number;
  /** The name or address of the building or property; null for the whole company. */
  belongsTo: string | null;
  snippet: string;
  updatedAt: string;
}

export type HubRecordInput = Partial<RecordFields>;

export type DocumentKind = 'Tenancy' | 'Renewal' | 'Bond' | 'Rules' | 'Registration' | 'Report' | 'Letter' | 'Other';

interface DocumentFields {
  kind: DocumentKind;
  title: string;
  /** Inside the shared folder. */
  filePath: string;
  documentDate: string | null;
  isArchived: boolean;
}

/** Where a file is kept. The file itself is not in Schedora. Exactly one of the links is set. */
export interface HubDocument extends RecordLink, DocumentFields {
  id: number;
  belongsTo: string;
  source: string | null;
  verifiedOn: string | null;
  updatedAt: string;
}

export type HubDocumentInput = Partial<DocumentFields>;

interface ImportCounts { total: number; new: number; filled: number; unchanged: number; skipped: number }

export interface PropertyHubImportProblem {
  list: string;
  /** From 1. */
  row: number;
  address: string | null;
  reason: string;
  /** False when only a part of the row is left out. */
  rowSkipped: boolean;
}

export interface PropertyHubImportConflict {
  list: string;
  row: number;
  address: string | null;
  field: string;
  saved: unknown;
  inFile: unknown;
  savedSource: string | null;
  savedVerifiedOn: string | null;
  inFileSource: string | null;
  inFileVerifiedOn: string | null;
  /** Of the saved record. */
  updatedAt: string;
  /** Chosen, but the record has been changed since the preview, so the saved value was kept. */
  changedSincePreview: boolean;
}

export interface PropertyHubImportResult {
  /** False for a preview. */
  saved: boolean;
  generatedOn: string | null;
  buildings: ImportCounts;
  propertyDetails: ImportCounts;
  tenancies: ImportCounts;
  records: ImportCounts;
  documents: ImportCounts;
  /** Saved values that were replaced because they were chosen. */
  taken: number;
  problems: PropertyHubImportProblem[];
  conflicts: PropertyHubImportConflict[];
}
