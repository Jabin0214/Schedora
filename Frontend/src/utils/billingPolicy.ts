import { InspectionType } from '../types/api';
import type { BillingPolicy, BillingPolicyValue, InspectionRecordDto } from '../types/api';

export function normalizeBillingPolicy(value: BillingPolicyValue | null | undefined): BillingPolicy {
  if (value === 0 || value === 'SixMonthFree') return 'SixMonthFree';
  return 'ThreeMonthToggle';
}

export function isSixMonthFreePolicy(value: BillingPolicyValue | null | undefined): boolean {
  return normalizeBillingPolicy(value) === 'SixMonthFree';
}

/**
 * Charged and free take turns over routine inspections only; a viewing or repair visit in between does not count.
 * Expects the newest record first.
 */
export function getSuggestedBillable(
  billingPolicy: BillingPolicyValue | null | undefined,
  records: Pick<InspectionRecordDto, 'type' | 'isCharged'>[]
): boolean {
  if (isSixMonthFreePolicy(billingPolicy)) return false;
  const latestRoutine = records.find(record => record.type === InspectionType.Routine);
  return latestRoutine ? !latestRoutine.isCharged : true;
}
