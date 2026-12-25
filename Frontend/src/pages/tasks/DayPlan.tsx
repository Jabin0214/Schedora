import React from 'react';
import { Button } from 'antd';
import type { Dayjs } from 'dayjs';
import type { CombinedTask } from '../../types/api';
import { splitAddress } from '../../utils/address';
import { followUpTimes, formatTime, visitsOnDay } from './agenda';

interface DayPlanProps {
  /** All open tasks. */
  tasks: CombinedTask[];
  /** The task being edited, which is not a clash with itself. */
  taskId?: number;
  address?: string;
  value?: Dayjs | null;
  onPick: (time: Dayjs) => void;
}

/** Shown under a time field: what is already planned that day, and times next to visits in the same building. */
export const DayPlan: React.FC<DayPlanProps> = ({ tasks, taskId, address, value, onPick }) => {
  const others = tasks.filter(task => task.id !== taskId);
  const nearby = followUpTimes(others, address);
  const planned = value ? visitsOnDay(others, value) : [];
  if (!value && nearby.length === 0) return null;

  return (
    <div className="day-plan">
      {nearby.length > 0 && (
        <div className="day-plan-nearby">
          Right after a visit in this building:
          {nearby.map(time => (
            <Button key={time.valueOf()} size="small" onClick={() => onPick(time)}>
              {time.format('ddd D MMM')}, {formatTime(time.toISOString())}
            </Button>
          ))}
        </div>
      )}
      {value && (
        <div>
          <div className="day-plan-title">
            {value.format('ddd D MMM')}: {planned.length === 0
              ? 'nothing else planned'
              : `${planned.length} other ${planned.length === 1 ? 'visit' : 'visits'}`}
          </div>
          {planned.map(visit => (
            <div className="day-plan-row" key={visit.id}>
              <span>{formatTime(visit.scheduledAt)}</span>
              {splitAddress(visit.propertyAddress).street}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
