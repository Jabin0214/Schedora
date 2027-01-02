import dayjs from 'dayjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExpiringTenancy, PropertyDetails, Tenancy } from '../../types/propertyHub';
import { BUILDING_FIELDS, changedFields, conflictingFields, TENANCY_FIELDS, toFormValues } from './hubFields';
import { continuedTenancy, formatMoney, leaseEndNotice, needsDecision, noticeDeadline, noticesDue, paymentReference, splitTenancies, tenancyPeriod } from './tenancyText';

const tenancy = (values: Partial<Tenancy>): Tenancy => ({
  id: 1, propertyId: 1, subUnit: null, tenantNames: 'Tenant A', startDate: '2026-04-05', endDate: '2027-04-04', weeks: 52,
  weeklyRent: 500.5, bond: 2000, rentInAdvance: null, status: 'Active', renewalStatus: 'NotAsked', documentPath: null, isPeriodic: null, notApplicable: null,
  notes: null, source: null, verifiedOn: null, updatedAt: '2027-01-01T00:00:00Z', ...values,
});

describe('changedFields', () => {
  it('sends nothing when the form was not touched', () => {
    const saved = tenancy({});
    expect(changedFields(TENANCY_FIELDS, saved, toFormValues(TENANCY_FIELDS, saved))).toEqual({});
  });

  it('sends only what changed, with null for what was emptied', () => {
    const saved = tenancy({ notes: 'Old note' });
    const values = { ...toFormValues(TENANCY_FIELDS, saved), notes: '  ', endDate: dayjs('2027-05-01'), bond: null, startDate: null };
    expect(changedFields(TENANCY_FIELDS, saved, values)).toEqual({ notes: null, endDate: '2027-05-01', bond: null, startDate: null });
  });

  it('keeps line breaks inside a text and zero as a value', () => {
    expect(changedFields(TENANCY_FIELDS, tenancy({}), { ...toFormValues(TENANCY_FIELDS, tenancy({})), notes: 'a\nb ', rentInAdvance: 0 }))
      .toEqual({ notes: 'a\nb', rentInAdvance: 0 });
  });

  it('sends every filled field of a new record', () => {
    expect(changedFields(BUILDING_FIELDS, {}, { streetAddress: '10 Example Street', name: undefined })).toEqual({ streetAddress: '10 Example Street' });
  });
});

describe('conflictingFields', () => {
  it('names only edited fields that now hold something else', () => {
    const saved = tenancy({ notes: 'Old', bond: 2000, weeklyRent: 500 });
    const changes = { notes: 'Mine', bond: 2100, endDate: '2027-05-01' };
    expect(conflictingFields(TENANCY_FIELDS, saved, changes, { ...saved, weeklyRent: 510 })).toEqual([]);
    expect(conflictingFields(TENANCY_FIELDS, saved, changes, { ...saved, notes: 'Theirs', bond: 2100, endDate: null })).toEqual(['End', 'Notes']);
  });
});

describe('continuedTenancy', () => {
  it('starts the day after, and leaves the rest to be filled in', () => {
    expect(continuedTenancy(tenancy({ subUnit: 'Unit 1', endDate: '2027-02-28', notes: 'Old note' }))).toEqual({
      tenantNames: 'Tenant A', subUnit: 'Unit 1', weeklyRent: 500.5, startDate: '2027-03-01', status: 'Active', renewalStatus: 'NotAsked',
    });
    expect(continuedTenancy(tenancy({ endDate: null })).startDate).toBeNull();
  });
});

describe('notice that a tenancy will not be renewed', () => {
  const expiring = (values: Partial<ExpiringTenancy> = {}): ExpiringTenancy =>
    ({ ...tenancy({}), propertyAddress: '1 Example Street', daysLeft: 60, nextTenancyStart: null, ...values });
  afterEach(() => vi.unstubAllEnvs());

  it.each(['Pacific/Auckland', 'UTC', 'America/Los_Angeles'])('is due 21 calendar days before the end, also across daylight saving (%s)', zone => {
    vi.stubEnv('TZ', zone);
    expect(new Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    const due = (endDate: string) => noticeDeadline(expiring({ endDate }))?.date;
    // New Zealand changes its clocks on 4 April and 26 September 2027.
    expect(['2027-04-03', '2027-04-04', '2027-04-05', '2027-04-25', '2027-09-26', '2027-10-17'].map(due))
      .toEqual(['2027-03-13', '2027-03-14', '2027-03-15', '2027-04-04', '2027-09-05', '2027-09-26']);
    const term = (startDate: string, endDate: string) => noticeDeadline(expiring({ startDate, endDate })) !== null;
    expect([term('2027-02-01', '2027-05-01'), term('2027-02-01', '2027-04-30')], '90 and 89 days, over the end').toEqual([true, false]);
    expect([term('2027-08-01', '2027-10-29'), term('2027-08-01', '2027-10-28')], '90 and 89 days, over the start').toEqual([true, false]);
  });

  it('counts the days left for it', () => {
    expect([28, 21, 20].map(daysLeft => noticeDeadline(expiring({ daysLeft }))?.daysLeft)).toEqual([7, 0, -1]);
  });

  it('is not shown without a start date or when the next tenancy is recorded', () => {
    expect(noticeDeadline(expiring({ startDate: null }))).toBeNull();
    expect(noticeDeadline(expiring({ nextTenancyStart: '2027-04-06' }))).toBeNull();
  });

  it('needs a decision only inside the period and while the renewal is open', () => {
    expect([91, 90, 21, 20, -1].map(daysLeft => needsDecision(expiring({ daysLeft })))).toEqual([false, true, true, false, false]);
    expect((['NotAsked', 'Waiting', 'Renewing', 'NotRenewing'] as const).map(renewalStatus => needsDecision(expiring({ renewalStatus }))))
      .toEqual([true, true, false, false]);
    expect(needsDecision(expiring({ nextTenancyStart: '2027-04-06' }))).toBe(false);
  });

  it('is due soon in the last two weeks for giving notice', () => {
    const daysLeft = [20, 21, 35, 36];
    expect(noticesDue(daysLeft.map(days => expiring({ daysLeft: days }))).map(t => t.daysLeft)).toEqual([21, 35]);
  });
});

describe('splitTenancies', () => {
  it('keeps two active tenancies of one property, the earlier one first', () => {
    const next = tenancy({ id: 2, startDate: '2027-04-10' });
    const draft = tenancy({ id: 3, status: 'Draft', startDate: '2026-01-01' });
    const { current, past } = splitTenancies([next, draft, tenancy({}), tenancy({ id: 4, status: 'Ended' }), tenancy({ id: 5, status: 'Renewed' })]);
    expect(current.map(t => t.id)).toEqual([1, 2, 3]);
    expect(past.map(t => t.id)).toEqual([4, 5]);
  });

  it('orders parts of a property by their number', () => {
    const parts = ['Unit 10', 'Unit 2'].map((subUnit, id) => tenancy({ id, subUnit }));
    expect(splitTenancies(parts).current.map(t => t.subUnit)).toEqual(['Unit 2', 'Unit 10']);
  });
});

describe('texts', () => {
  it('says how far away the end of a tenancy is', () => {
    const now = dayjs('2027-04-04T20:00');
    expect(leaseEndNotice('2027-04-04', now)).toEqual({ text: 'Ends today', overdue: false });
    expect(leaseEndNotice('2027-04-05', now)?.text).toBe('Ends in 1 day');
    expect(leaseEndNotice('2027-04-02', now)).toEqual({ text: 'Ended 2 days ago', overdue: true });
    expect(leaseEndNotice('2027-07-03', now)?.text).toBe('Ends in 90 days');
    expect(leaseEndNotice('2027-07-04', now)).toBeNull();
    expect(leaseEndNotice(null, now)).toBeNull();
  });

  it('describes incomplete periods', () => {
    expect(tenancyPeriod({ startDate: '2026-04-05', endDate: '2027-04-04' })).toBe('5 Apr 2026 – 4 Apr 2027');
    expect(tenancyPeriod({ startDate: '2026-04-05', endDate: null })).toBe('From 5 Apr 2026');
    expect(tenancyPeriod({ startDate: null, endDate: '2027-04-04' })).toBe('Until 4 Apr 2027');
    expect(tenancyPeriod({ startDate: null, endDate: null })).toBe('No dates recorded');
  });

  it('writes amounts with cents only when there are any', () => {
    expect(formatMoney(2000)).toBe('$2,000');
    expect(formatMoney(500.5)).toBe('$500.50');
  });

  it('falls back to the unit number and building code as the payment reference', () => {
    const details = { paymentReference: null, unitNumber: '1A', building: { paymentReferenceCode: 'EX10' } } as PropertyDetails;
    expect(paymentReference(details)).toBe('1A EX10');
    expect(paymentReference({ ...details, paymentReference: 'OWN' })).toBe('OWN');
    expect(paymentReference({ ...details, building: null })).toBeNull();
  });
});
