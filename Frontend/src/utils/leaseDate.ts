import dayjs, { type Dayjs } from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { nzToday } from './nzDate';

dayjs.extend(customParseFormat);

const FORMATS = ['D/M/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD', 'D MMM YYYY', 'DD MMM YYYY'];

/** The end date is kept as written in the imported file, so only dates that can be read count as past. */
export function describeLeaseEnd(leaseDateEnded: string, now: Dayjs = nzToday()): string {
  const date = dayjs(leaseDateEnded.trim(), FORMATS, true);
  return `${date.isValid() && date.isBefore(now, 'day') ? 'Lease ended' : 'Lease ends'} ${leaseDateEnded}`;
}
