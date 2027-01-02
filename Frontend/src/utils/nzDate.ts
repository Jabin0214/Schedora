import dayjs, { type Dayjs } from 'dayjs';

const nzDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Today in New Zealand, wherever the device is. For counting days to a date; not a moment in time. */
export const nzToday = (now = new Date()): Dayjs => dayjs(nzDate.format(now));
