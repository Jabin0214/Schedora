// Requests for buildings, room details and tenancies. See docs/PROPERTY_HUB.md.
import api from '../api';
import { API_BASE_URL } from '../config/api';
import type {
  Building, BuildingCreate, BuildingUpdate, BuildingWithUnits, ExpiringTenancy,
  HubDocument, HubDocumentInput, HubRecord, HubRecordInput, HubRecordSummary, MissingInfo, RecordCategory,
  PropertyDetails, PropertyDetailsUpdate, PropertyHubImportConflict, PropertyHubImportResult, Tenancy, TenancyInput, Today,
} from '../types/propertyHub';

const BUILDINGS = `${API_BASE_URL}/buildings`;
const TENANCIES = `${API_BASE_URL}/tenancies`;
const RECORDS = `${API_BASE_URL}/records`;
const DOCUMENTS = `${API_BASE_URL}/documents`;
const property = (id: number) => `${API_BASE_URL}/properties/${id}`;

/**
 * For changes: the updatedAt of the record they are based on. The server answers 409 and saves nothing when
 * the record has another one by then. Null means that nothing was recorded yet.
 */
type Expected = string | null | undefined;

export interface RecordFilter {
  query?: string;
  category?: RecordCategory;
  /** Only those of the building itself. */
  buildingId?: number;
  /** Those of the property, of its tenancies and of its building. */
  propertyId?: number;
  companyWide?: boolean;
  includeArchived?: boolean;
}

export const propertyHub = {
  buildings: async (query?: string) => (await api.get<Building[]>(BUILDINGS, { params: { query } })).data,
  building: async (id: number) => (await api.get<BuildingWithUnits>(`${BUILDINGS}/${id}`)).data,
  addBuilding: async (values: BuildingCreate) => (await api.post<Building>(BUILDINGS, values)).data,
  updateBuilding: async (id: number, changes: BuildingUpdate, expectedUpdatedAt: Expected) =>
    (await api.put<Building>(`${BUILDINGS}/${id}`, { ...changes, expectedUpdatedAt })).data,

  details: async (propertyId: number) => (await api.get<PropertyDetails>(`${property(propertyId)}/details`)).data,
  updateDetails: async (propertyId: number, changes: PropertyDetailsUpdate, expectedUpdatedAt: Expected) =>
    (await api.put<PropertyDetails>(`${property(propertyId)}/details`, { ...changes, expectedUpdatedAt })).data,

  tenancies: async (propertyId: number) => (await api.get<Tenancy[]>(`${property(propertyId)}/tenancies`)).data,
  /** One tenancy as it is saved now. */
  tenancy: async ({ id, propertyId }: Pick<Tenancy, 'id' | 'propertyId'>) =>
    (await propertyHub.tenancies(propertyId)).find(t => t.id === id),
  addTenancy: async (propertyId: number, values: TenancyInput) =>
    (await api.post<Tenancy>(`${property(propertyId)}/tenancies`, values)).data,
  updateTenancy: async (id: number, changes: TenancyInput, expectedUpdatedAt: Expected) =>
    (await api.put<Tenancy>(`${TENANCIES}/${id}`, { ...changes, expectedUpdatedAt })).data,
  expiringTenancies: async (days = 90) =>
    (await api.get<ExpiringTenancy[]>(`${TENANCIES}/expiring`, { params: { days } })).data,
  today: async () => (await api.get<Today>(`${API_BASE_URL}/today`)).data,
  missingInfo: async () => (await api.get<MissingInfo[]>(`${API_BASE_URL}/missing-info`)).data,
  /** Renewed tenancies without one that follows. */
  unrecordedRenewals: async () => (await api.get<ExpiringTenancy[]>(`${TENANCIES}/unrecorded-renewals`)).data,

  /** Without the whole texts. */
  records: async (filter: RecordFilter) => (await api.get<HubRecordSummary[]>(RECORDS, { params: filter })).data,
  record: async (id: number) => (await api.get<HubRecord>(`${RECORDS}/${id}`)).data,
  addRecord: async (values: HubRecordInput) => (await api.post<HubRecord>(RECORDS, values)).data,
  updateRecord: async (id: number, changes: HubRecordInput, expectedUpdatedAt: Expected) =>
    (await api.put<HubRecord>(`${RECORDS}/${id}`, { ...changes, expectedUpdatedAt })).data,

  /** Those of the building itself; or those of the property, of its tenancies and of its building. */
  documents: async (params: { buildingId?: number; propertyId?: number; includeArchived?: boolean }) =>
    (await api.get<HubDocument[]>(DOCUMENTS, { params })).data,
  document: async (id: number) => (await api.get<HubDocument>(`${DOCUMENTS}/${id}`)).data,
  updateDocument: async (id: number, changes: HubDocumentInput, expectedUpdatedAt: Expected) =>
    (await api.put<HubDocument>(`${DOCUMENTS}/${id}`, { ...changes, expectedUpdatedAt })).data,

  /** Everything as a file for the import, and the number of entries it could not hold. */
  exportFile: async () => {
    const { data } = await api.get<string>(`${API_BASE_URL}/property-hub/export`, { responseType: 'text' });
    const { generatedOn, leftOut } = JSON.parse(data) as { generatedOn: string; leftOut?: unknown[] };
    return { text: data, name: `property-hub-${generatedOn}.json`, leftOut: leftOut?.length ?? 0 };
  },

  /**
   * A preview saves nothing. An import is saved as a whole or not at all. Saved values are only replaced for
   * the conflicts in `take`, which come from the preview.
   */
  importFile: async (action: 'preview' | 'import', file: File, take: PropertyHubImportConflict[] = []) => {
    const form = new FormData();
    form.append('file', file);
    if (take.length > 0)
      form.append('choices', JSON.stringify(take.map(({ list, row, field, inFile, updatedAt }) => ({ list, row, field, inFile, updatedAt }))));
    return (await api.post<PropertyHubImportResult>(`${API_BASE_URL}/property-hub/${action}`, form,
      { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },
};
