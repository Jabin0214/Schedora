import type { Building, ExpiringTenancy } from '../../types/propertyHub';

export const buildingTitle = ({ name, streetAddress }: Pick<Building, 'name' | 'streetAddress'>) => name ?? streetAddress;

/** Every word has to appear somewhere in what identifies the building. */
export function matchesBuilding(building: Building, query: string): boolean {
  const text = [building.name, building.streetAddress, building.suburb, building.postcode, building.bodyCorporateNumber,
    building.managerName, building.paymentReferenceCode].filter(Boolean).join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => text.includes(word));
}

export function splitExpiring(tenancies: ExpiringTenancy[]): { overdue: ExpiringTenancy[]; upcoming: ExpiringTenancy[] } {
  return { overdue: tenancies.filter(t => t.daysLeft < 0), upcoming: tenancies.filter(t => t.daysLeft >= 0) };
}
