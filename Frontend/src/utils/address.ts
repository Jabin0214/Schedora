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
