import dayjs, { type Dayjs } from 'dayjs';
import type { ActiveTenancy, ExpiringTenancy, PropertyDetails, Tenancy, TenancyInput } from '../../types/propertyHub';
import { nzToday } from '../../utils/nzDate';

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
export function leaseEndNotice(endDate: string | null, now: Dayjs = nzToday()): { text: string; overdue: boolean } | null {
  if (!endDate) return null;
  const days = dayjs(endDate).diff(now.startOf('day'), 'day');
  return days > 90 ? null : { text: daysLeftText(days), overdue: days < 0 };
}

/**
 * When notice that a fixed term will not be renewed is given: between 90 and 21 days before it ends.
 * A reminder of how the office works, not legal advice.
 */
export const NOTICE_DAYS = { earliest: 90, latest: 21 };

/**
 * The last day to give notice, and how many days are left for it: negative once it has passed.
 * Null without a start date, for a term under 90 days, and when the next tenancy is recorded already.
 */
export function noticeDeadline(
  { startDate, endDate, daysLeft, nextTenancyStart }: Pick<ExpiringTenancy, 'startDate' | 'endDate' | 'daysLeft' | 'nextTenancyStart'>,
): { date: string; daysLeft: number } | null {
  if (!startDate || !endDate || nextTenancyStart) return null;
  // Both the first and the last day belong to the term.
  if (dayjs(endDate).diff(dayjs(startDate), 'day') + 1 < NOTICE_DAYS.earliest) return null;
  return { date: dayjs(endDate).subtract(NOTICE_DAYS.latest, 'day').format('YYYY-MM-DD'), daysLeft: daysLeft - NOTICE_DAYS.latest };
}

/** Notice can still be given, and nobody has decided yet whether to renew. */
export function needsDecision(tenancy: ExpiringTenancy): boolean {
  const deadline = noticeDeadline(tenancy);
  return !!deadline && deadline.daysLeft >= 0 && tenancy.daysLeft <= NOTICE_DAYS.earliest
    && (tenancy.renewalStatus === 'NotAsked' || tenancy.renewalStatus === 'Waiting');
}

/** Those whose last day to give notice is close, the first one first. */
export const noticesDue = (tenancies: ExpiringTenancy[], withinDays = 14): ExpiringTenancy[] =>
  tenancies.filter(tenancy => needsDecision(tenancy) && noticeDeadline(tenancy)!.daysLeft <= withinDays);

export const formatMoney = (amount: number) =>
  `$${amount.toLocaleString('en-NZ', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** The saved payment reference, or else the unit number followed by the building's code. */
export function paymentReference({ paymentReference: own, unitNumber, building }: PropertyDetails): string | null {
  if (own) return own;
  return unitNumber && building?.paymentReferenceCode ? `${unitNumber} ${building.paymentReferenceCode}` : null;
}
