import type { TenantContact } from '../types/api';

export interface TenantPhone {
  /** As saved, for reading. */
  label: string;
  /** Digits only, with a leading + kept, for tel: and sms: links. */
  dial: string;
}

/** Tenant phone numbers without repeats. One contact may hold several numbers. */
export function getTenantPhones(contacts: Pick<TenantContact, 'phone'>[]): TenantPhone[] {
  const byDial = new Map<string, TenantPhone>();
  contacts
    .flatMap(contact => (contact.phone ?? '').split(/[/,;|\r\n]+/))
    .map(text => text.trim())
    .forEach(label => {
      const digits = label.replace(/\D/g, '');
      if (digits.length < 6) return;
      const dial = label.replace(/^[^\d+]+/, '').startsWith('+') ? `+${digits}` : digits;
      if (!byDial.has(dial)) byDial.set(dial, { label, dial });
    });
  return Array.from(byDial.values());
}

/** Google Maps directions from the current place. Opens the app on phones that have it. */
export const buildDirectionsLink = (address: string): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${address.trim()}, New Zealand`)}`;
