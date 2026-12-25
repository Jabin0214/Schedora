import { describe, expect, it } from 'vitest';
import { InspectionType } from '../types/api';
import { getSuggestedBillable } from './billingPolicy';

const record = (type: number, isCharged: boolean) => ({ type: type as InspectionType, isCharged });
const viewing = 5;
const { Routine, MoveOut } = InspectionType;

describe('getSuggestedBillable', () => {
  it.each([
    ['a charged routine', [record(Routine, true)], false],
    ['a free routine', [record(Routine, false)], true],
    ['a free viewing after a charged routine', [record(viewing, false), record(Routine, true)], false],
    ['several other visits after a free routine', [record(viewing, true), record(viewing, true), record(MoveOut, true), record(Routine, false)], true],
    ['only other visits', [record(viewing, true)], true],
    ['no visits', [], true],
  ])('takes turns after %s', (_, records, expected) => {
    expect(getSuggestedBillable('ThreeMonthToggle', records)).toBe(expected);
  });

  it('is always free on a six-month cycle', () => {
    expect(getSuggestedBillable('SixMonthFree', [record(Routine, false)])).toBe(false);
  });
});
