import dayjs, { type Dayjs } from 'dayjs';
import { InspectionType } from '../../types/api';
import type { CombinedTask, InspectionRecordDto } from '../../types/api';
import type { Tenancy } from '../../types/propertyHub';
import { nzToday } from '../../utils/nzDate';

export interface InspectionPlan {
  type: InspectionType;
  /** The day the tenancy starts or ends; null when it is not known. */
  day: string | null;
}

/** Further back it is old information that is being recorded, not a tenant who is moving. */
const RECENT_DAYS = 31;

type State = Pick<Tenancy, 'status' | 'renewalStatus'>;

/** The inspection that a saved tenancy asks for: move-in once it is active, move-out once it is known to end. */
export function inspectionFor(before: State | null, saved: State & Pick<Tenancy, 'startDate' | 'endDate'>, today: Dayjs = nzToday()): InspectionPlan | null {
  const isRecent = (day: string | null) => !day || dayjs(day).diff(today.startOf('day'), 'day') >= -RECENT_DAYS;
  const starts = saved.status === 'Active' && (!before || before.status === 'Draft');
  const ends = !!before && ((saved.status === 'Ended' && before.status !== 'Ended')
    || (saved.status === 'Active' && saved.renewalStatus === 'NotRenewing' && before.renewalStatus !== 'NotRenewing'));
  if (ends && isRecent(saved.endDate)) return { type: InspectionType.MoveOut, day: saved.endDate };
  if (starts && isRecent(saved.startDate)) return { type: InspectionType.MoveIn, day: saved.startDate };
  return null;
}

/** Whether such a visit is planned already, or was done around that day. */
export const isPlanned = (
  { type, day }: InspectionPlan, propertyId: number,
  tasks: Pick<CombinedTask, 'propertyId' | 'type'>[], records: Pick<InspectionRecordDto, 'type' | 'executionDate'>[], today: Dayjs = nzToday(),
) =>
  tasks.some(task => task.propertyId === propertyId && task.type === type)
  || records.some(record => record.type === type && Math.abs(dayjs(record.executionDate).diff(day ?? today, 'day')) <= RECENT_DAYS);

/** Opens the form for a new task with the property, the type and the day filled in. Nothing is saved yet. */
export const newTaskLink = (propertyId: number, { type, day }: InspectionPlan) =>
  `/tasks?add=${propertyId}&type=${type}${day ? `&day=${day}` : ''}`;
