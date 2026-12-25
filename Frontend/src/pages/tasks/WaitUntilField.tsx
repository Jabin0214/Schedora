import React from 'react';
import { Button, Form } from 'antd';
import dayjs from 'dayjs';
import { DateTimePicker } from '../../components/DateTimePicker';
import { toUpcomingYear } from '../../utils/typedDate';
import './waitUntil.css';

interface WaitUntilFieldProps {
  onPick: (day: dayjs.Dayjs) => void;
}

/** The "waitUntil" form item, for tasks that have no time yet. */
export const WaitUntilField: React.FC<WaitUntilFieldProps> = ({ onPick }) => (
  <div className="wait-until">
    <Form.Item
      name="waitUntil"
      label="Wait until"
      extra="Not a visit. The task stays under Waiting and comes back to the top of To arrange that day."
      normalize={value => toUpcomingYear(value)}
    >
      <DateTimePicker
        showTime={false}
        // No weekday in the first format, see TaskDrawer.
        format={['D MMM YYYY', 'YYYY-MM-DD', 'MM-DD', 'MM/DD', 'M/D']}
        placeholder="For example, when the tenant is back"
        style={{ width: '100%' }}
      />
    </Form.Item>
    <div className="wait-until-quick" role="group" aria-label="Wait until">
      <Button size="small" onClick={() => onPick(dayjs().add(1, 'week').startOf('day'))}>In a week</Button>
      <Button size="small" onClick={() => onPick(dayjs().add(2, 'week').startOf('day'))}>In 2 weeks</Button>
      <Button size="small" onClick={() => onPick(dayjs().add(1, 'month').startOf('day'))}>In a month</Button>
    </div>
  </div>
);
