import { afterEach, describe, expect, it, vi } from 'vitest';
import { leaseEndNotice } from '../pages/properties/tenancyText';
import { describeLeaseEnd } from './leaseDate';
import { nzToday } from './nzDate';

describe.each(['Pacific/Auckland', 'UTC', 'America/Los_Angeles'])('on a device set to %s', zone => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  // New Zealand changes its clocks on 4 April and 26 September 2027.
  it.each([
    ['2027-01-01T10:59:00Z', '2027-01-01'],
    ['2027-01-01T11:00:00Z', '2027-01-02'],
    ['2027-04-04T11:59:00Z', '2027-04-04'],
    ['2027-04-04T12:00:00Z', '2027-04-05'],
    ['2027-09-26T10:59:00Z', '2027-09-26'],
    ['2027-09-26T11:00:00Z', '2027-09-27'],
  ])('%s is %s', (now, today) => {
    vi.stubEnv('TZ', zone);
    expect(nzToday(new Date(now)).format('YYYY-MM-DD')).toBe(today);
  });

  it('counts the days of a lease from the New Zealand day', () => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ now: new Date('2027-04-04T12:00:00Z') });
    expect(leaseEndNotice('2027-04-05')?.text).toBe('Ends today');
    expect(leaseEndNotice('2027-04-04')).toEqual({ text: 'Ended 1 day ago', overdue: true });
    expect(leaseEndNotice('2027-04-06')?.text).toBe('Ends in 1 day');
    expect([describeLeaseEnd('04/04/2027'), describeLeaseEnd('05/04/2027')]).toEqual(['Lease ended 04/04/2027', 'Lease ends 05/04/2027']);
  });
});
