import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import { InspectionType } from '../../types/api';
import type { Tenancy } from '../../types/propertyHub';
import { inspectionFor, isPlanned, newTaskLink } from './planInspection';

const today = dayjs('2027-04-04');
const tenancy = (values: Partial<Tenancy> = {}) =>
  ({ status: 'Active', renewalStatus: 'NotAsked', startDate: '2027-04-10', endDate: '2028-04-09', ...values }) as Tenancy;
const { MoveIn, MoveOut, Routine } = InspectionType;

describe('the inspection that a tenancy asks for', () => {
  it('is a move-in once the tenancy is active', () => {
    expect(inspectionFor(null, tenancy(), today)).toEqual({ type: MoveIn, day: '2027-04-10' });
    expect(inspectionFor(tenancy({ status: 'Draft' }), tenancy(), today)).toEqual({ type: MoveIn, day: '2027-04-10' });
    expect(inspectionFor(null, tenancy({ startDate: null }), today)).toEqual({ type: MoveIn, day: null });
    expect(inspectionFor(null, tenancy({ status: 'Draft' }), today)).toBeNull();
    expect(inspectionFor(null, tenancy({ status: 'Ended' }), today)).toBeNull();
  });

  it('is a move-out once the tenancy is known to end', () => {
    const plan = { type: MoveOut, day: '2028-04-09' };
    expect(inspectionFor(tenancy(), tenancy({ renewalStatus: 'NotRenewing' }), today)).toEqual(plan);
    expect(inspectionFor(tenancy(), tenancy({ status: 'Ended' }), today)).toEqual(plan);
  });

  it('is none for other changes and for old information', () => {
    expect(inspectionFor(tenancy(), tenancy({ renewalStatus: 'Waiting' }), today)).toBeNull();
    expect(inspectionFor(tenancy({ renewalStatus: 'NotRenewing' }), tenancy({ renewalStatus: 'NotRenewing', endDate: '2027-05-01' }), today)).toBeNull();
    expect(inspectionFor(tenancy({ status: 'Ended' }), tenancy({ status: 'Ended' }), today)).toBeNull();
    expect(inspectionFor(null, tenancy({ startDate: '2027-03-03' }), today)).toBeNull();
    expect(inspectionFor(null, tenancy({ startDate: '2027-03-04' }), today)).not.toBeNull();
    expect(inspectionFor(tenancy(), tenancy({ status: 'Ended', endDate: '2026-04-04' }), today)).toBeNull();
  });

  it('is not asked for twice', () => {
    const plan = { type: MoveOut, day: '2027-04-10' };
    expect(isPlanned(plan, 1, [{ propertyId: 1, type: MoveOut }], [], today)).toBe(true);
    expect(isPlanned(plan, 1, [{ propertyId: 2, type: MoveOut }, { propertyId: 1, type: Routine }], [], today)).toBe(false);
    expect(isPlanned(plan, 1, [], [{ type: MoveOut, executionDate: '2027-04-08T10:00:00' }], today)).toBe(true);
    expect(isPlanned(plan, 1, [], [{ type: MoveOut, executionDate: '2026-04-08T10:00:00' }], today)).toBe(false);
  });

  it('opens the form for a new task', () => {
    expect(newTaskLink(7, { type: MoveIn, day: '2027-04-10' })).toBe('/tasks?add=7&type=0&day=2027-04-10');
    expect(newTaskLink(7, { type: MoveOut, day: null })).toBe('/tasks?add=7&type=1');
  });
});
