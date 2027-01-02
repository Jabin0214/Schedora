import type { ActiveTenancy } from './propertyHub';

export interface TaskTypeConfig {
  id: number;
  name: string;
  color: string;
  displayOrder: number;
}

export const InspectionType = {
  MoveIn: 0,
  MoveOut: 1,
  Routine: 2,
  Other: 3,
} as const;
export type InspectionType = typeof InspectionType[keyof typeof InspectionType];
export type BillingPolicy = 'SixMonthFree' | 'ThreeMonthToggle';
export type BillingPolicyValue = BillingPolicy | 0 | 1;

export interface Property {
  id: number;
  address: string;
  propertyCondition?: string | null;
  ownerName?: string | null;
  isActive?: boolean;
  billingPolicy?: BillingPolicyValue;
  tenantContactCount?: number;
  tenantContactSummary?: string;
  /** yyyy-MM-dd, one for each active tenancy; only in the property list, like nextInspectionAt. */
  leaseEnds?: string[];
  activeTenancies?: ActiveTenancy[];
  buildingName?: string | null;
  nextInspectionAt?: string | null;
}

export interface TenantContact {
  id: number;
  propertyId: number;
  propertyAddress: string;
  sourceAddress: string;
  phone: string;
  email: string;
  leaseDateEnded: string;
  importedAt: string;
  /** Has moved out, and is kept for reference only. */
  isFormer: boolean;
  /** Marked as former, or the tenancy has ended. */
  hasLeft: boolean;
  /** Whose contact this is; null when nobody knows. */
  tenant: string | null;
  tenancyId: number | null;
  /** The name as saved; null when tenant comes from the tenancy. */
  tenantName: string | null;
  /** Tenants of the property's active tenancies; only in the list of all contacts. */
  currentTenants?: string[];
}

export interface TenantContactImportUnmatched {
  sourceAddress: string;
  phone: string;
  email: string;
  leaseDateEnded: string;
}

export interface TenantContactImportResponse {
  totalRows: number;
  matchedRows: number;
  skippedRows: number;
  importedRows: number;
  matchedProperties: number;
  unmatchedRows: number;
  existingRowsToReplace: number;
  unchangedRows: number;
  newOrChangedRows: number;
  unmatched: TenantContactImportUnmatched[];
  /** Saved contacts of properties that the file lists without any phone or email. */
  oldContacts: TenantContact[];
  removedOldContacts: number;
  /** Rows for which the tenant is known. */
  namedRows: number;
  /** Saved contacts that lose the tenant a person chose. */
  lostTenants: TenantContact[];
}

export interface CombinedTask {
  id: number;
  taskType: 'inspection';
  propertyId?: number;
  propertyAddress?: string;
  propertyBillingPolicy?: BillingPolicyValue;
  scheduledAt?: string;
  /** yyyy-MM-dd: the first day to arrange the visit. Only set while there is no scheduledAt. */
  waitUntil?: string | null;
  type?: InspectionType;
  isBillable?: boolean;
  notes?: string;
}

export interface InspectionTaskDto {
  id: number;
  propertyId: number;
  propertyAddress?: string;
  scheduledAt?: string;
  waitUntil?: string | null;
  type: InspectionType;
  isBillable: boolean;
  notes?: string;
  billingPolicy: string;
}

export interface InspectionTaskCreateRequest {
  propertyId: number;
  scheduledAt?: string;
  waitUntil?: string;
  type: InspectionType;
  isBillable?: boolean;
  notes?: string;
}

export interface InspectionTaskUpdateRequest {
  propertyId: number;
  scheduledAt?: string;
  /** Left out: unchanged. Empty: removed. */
  waitUntil?: string;
  notes?: string;
  type: InspectionType;
  isBillable: boolean;
}

export interface TaskCompletionRequest {
  executionDate: string;
  parkingFee?: number;
}

export interface InspectionRecordDto {
  id: number;
  propertyId: number;
  propertyAddress?: string;
  executionDate: string;
  type: InspectionType;
  isCharged: boolean;
  workUnits: number;
  parkingFee?: number;
  /** Task notes / saved inspection record, kept when the task was completed. */
  notes?: string | null;
}

export interface DueInspection {
  propertyId: number;
  address: string;
  cycleMonths: number;
  /** NZ dates, yyyy-MM-dd. */
  lastInspectionDate?: string | null;
  dueDate?: string | null;
  /** Negative when overdue; null when there is no inspection to count from. */
  daysUntilDue?: number | null;
  /** A move-out after the last inspection: the property may be vacant. */
  movedOutDate?: string | null;
}

export interface AiInspectionPolishRequest {
  address?: string;
  inspectionType?: string;
  notes: string;
  tenantNotes?: string;
  landlordNotes?: string;
  isBillable: boolean;
  outputMode?: 'full' | 'generalOnly';
}

export interface AiInspectionPolishResponse {
  englishGeneralText: string;
  englishTenantText: string;
  englishLandlordText: string;
  chineseReferenceText: string;
  summary: string;
}

export interface AiInspectionExtraRequirements {
  text: string;
}

export interface AiTaskDraftRequest {
  text: string;
}

export interface AiTaskDraftPropertyCandidate {
  propertyId: number;
  address: string;
  billingPolicy: BillingPolicy;
}

export interface AiTaskDraftResponse {
  status: 'ready' | 'needsConfirmation';
  propertyId?: number;
  propertyAddress?: string;
  scheduledAt?: string;
  type: InspectionType;
  /** Null when the instruction did not mention charging. */
  isBillable?: boolean | null;
  notes?: string;
  addressQuery: string;
  propertyCandidates: AiTaskDraftPropertyCandidate[];
}

