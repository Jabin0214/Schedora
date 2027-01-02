import dayjs, { type Dayjs } from 'dayjs';
import type { ActiveTenancy, PropertyDetails, Tenancy, TenancyInput } from '../../types/propertyHub';

export const formatDay = (date: string) => dayjs(date).format('D MMM YYYY');

/**
 * Current: active ones and drafts. There can be several, when a property is let in parts or a new
 * tenancy is signed before the old one has ended, and all of them are shown.
 */
export function splitTenancies(tenancies: Tenancy[]): { current: Tenancy[]; past: Tenancy[] } {
  const isCurrent = ({ status }: Tenancy) => status === 'Active' || status === 'Draft';
  const key = (t: Tenancy) => `${t.status === 'Active' ? 0 : 1}|${t.subUnit ?? ''}|${t.startDate ?? t.endDate ?? '9'}`;
  return {
    current: tenancies.filter(isCurrent).sort((a, b) => key(a).localeCompare(key(b), 'en', { numeric: true })),
    past: tenancies.filter(t => !isCurrent(t)),
  };
}

export function tenancyPeriod({ startDate, endDate }: Pick<Tenancy, 'startDate' | 'endDate'>): string {
  if (startDate && endDate) return `${formatDay(startDate)} – ${formatDay(endDate)}`;
  if (startDate) return `From ${formatDay(startDate)}`;
  return endDate ? `Until ${formatDay(endDate)}` : 'No dates recorded';
}

/** "Unit 1 · Tenant A · until 4 Apr 2027". */
export const activeTenancyText = ({ subUnit, tenantNames, endDate }: ActiveTenancy) =>
  [subUnit, tenantNames ?? 'Tenant not recorded', endDate ? `until ${formatDay(endDate)}` : 'no end date'].filter(Boolean).join(' · ');

/** What the form for a new tenancy starts with after a renewal. All of it can be changed before saving. */
export const continuedTenancy = ({ tenantNames, subUnit, weeklyRent, endDate }: Tenancy): TenancyInput => ({
  tenantNames, subUnit, weeklyRent,
  startDate: endDate && dayjs(endDate).add(1, 'day').format('YYYY-MM-DD'),
  status: 'Active', renewalStatus: 'NotAsked',
});

/** "Ended 3 days ago", "Ends today", "Ends in 45 days". */
export function daysLeftText(days: number): string {
  const count = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`;
  return days < 0 ? `Ended ${count} ago` : days === 0 ? 'Ends today' : `Ends in ${count}`;
}

/** How far away the end is; further than 90 days it is not worth saying. */
export function leaseEndNotice(endDate: string | null, now: Dayjs = dayjs()): { text: string; overdue: boolean } | null {
  if (!endDate) return null;
  const days = dayjs(endDate).diff(now.startOf('day'), 'day');
  return days > 90 ? null : { text: daysLeftText(days), overdue: days < 0 };
}

export const formatMoney = (amount: number) =>
  `$${amount.toLocaleString('en-NZ', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** The saved payment reference, or else the unit number followed by the building's code. */
export function paymentReference({ paymentReference: own, unitNumber, building }: PropertyDetails): string | null {
  if (own) return own;
  return unitNumber && building?.paymentReferenceCode ? `${unitNumber} ${building.paymentReferenceCode}` : null;
}
