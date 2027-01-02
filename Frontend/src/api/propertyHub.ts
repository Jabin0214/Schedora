// Requests for buildings, room details and tenancies. See docs/PROPERTY_HUB.md.
import api from '../api';
import { API_BASE_URL } from '../config/api';
import type {
  Building, BuildingCreate, BuildingUpdate, BuildingWithUnits, ExpiringTenancy,
  PropertyDetails, PropertyDetailsUpdate, PropertyHubImportConflict, PropertyHubImportResult, Tenancy, TenancyInput,
} from '../types/propertyHub';

const BUILDINGS = `${API_BASE_URL}/buildings`;
const TENANCIES = `${API_BASE_URL}/tenancies`;
const property = (id: number) => `${API_BASE_URL}/properties/${id}`;

/**
 * For changes: the updatedAt of the record they are based on. The server answers 409 and saves nothing when
 * the record has another one by then. Null means that nothing was recorded yet.
 */
type Expected = string | null | undefined;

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
  /** Renewed tenancies without one that follows. */
  unrecordedRenewals: async () => (await api.get<ExpiringTenancy[]>(`${TENANCIES}/unrecorded-renewals`)).data,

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
