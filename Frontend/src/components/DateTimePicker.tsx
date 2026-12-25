import React from 'react';
import { DatePicker } from 'antd';
import type { DatePickerProps } from 'antd';
import type { Dayjs } from 'dayjs';

type DateTimePickerProps = Omit<DatePickerProps<Dayjs, false>, 'onChange' | 'onCalendarChange' | 'multiple'> & {
  onChange?: (value: Dayjs | null) => void;
};

/**
 * A date and time field whose value is always the one on screen. By default the picker reports a
 * typed or picked time only after OK, or a moment after the field loses focus, so tapping Add or
 * Save straight after typing a time saved the task without it.
 */
export const DateTimePicker: React.FC<DateTimePickerProps> = ({ onChange, ...props }) => (
  <DatePicker
    showTime
    {...props}
    onChange={value => onChange?.(value)}
    onCalendarChange={value => { if (value) onChange?.(value as Dayjs); }}
  />
);
