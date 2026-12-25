/**
 * Splits "3/18 Some Road (Suburb)" or "3/18 Some Road, Suburb" so that the part that tells tasks
 * apart stands out. "(Auckland City)" is on most addresses and says nothing, so it is left out.
 */
export function splitAddress(address?: string): { street: string; area: string } {
  const text = (address ?? '').trim();
  const match = text.match(/^(.+?)\s*(?:\(([^()]*)\)|,\s*(.*))$/);
  const area = (match?.[2] ?? match?.[3] ?? '').trim();
  return {
    street: match?.[1] ?? (text || 'No address'),
    area: /^auckland( city)?$/i.test(area) ? '' : area,
  };
}

/** "1207/8 Some Lane" is unit 1207 of the building at "8 Some Lane". */
export function splitUnit(address?: string): { unit: string; building: string } {
  const { street } = splitAddress(address);
  const match = street.match(/^([^/\s]+)\s*\/\s*(\d.*)$/);
  return match ? { unit: match[1], building: match[2] } : { unit: '', building: street };
}

/** Two addresses in the same building get the same key. */
export const buildingKey = (address?: string): string =>
  splitUnit(address).building.toLowerCase().replace(/\s+/g, ' ');

/** The address without "(Auckland City)", for lists. */
export function shortAddress(address?: string): string {
  const { street, area } = splitAddress(address);
  return area ? `${street}, ${area}` : street;
}

export interface Building<T> {
  building: string;
  items: T[];
}

/** Puts flats in the same building together, so they can be visited on one trip. Keeps the order given. */
export function groupByBuilding<T extends { address: string }>(items: T[]): Building<T>[] {
  const groups = new Map<string, Building<T>>();
  for (const item of items) {
    const key = buildingKey(item.address);
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { building: splitUnit(item.address).building, items: [item] });
  }
  return Array.from(groups.values());
}

const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Orders by street name, then street number, then unit, so that neighbours are listed together. */
export function compareAddresses(a: string, b: string): number {
  const [first, second] = [a, b].map(address => {
    const { unit, building } = splitUnit(address);
    const match = building.match(/^(\d\S*)\s+(.*)$/);
    return [match?.[2] ?? building, match?.[1] ?? '', unit];
  });
  return natural.compare(first[0], second[0]) || natural.compare(first[1], second[1]) || natural.compare(first[2], second[2]);
}
