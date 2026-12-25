import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import { buildingKey } from '../../utils/address';
import { sortTasks } from '../../hooks/taskBuckets';
import type { TaskBuckets } from '../../hooks/taskBuckets';
import type { CombinedTask } from '../../types/api';

dayjs.extend(isoWeek);

export interface AgendaSection {
  key: string;
  /** 'wrapUp': the visit time has passed, usually because the report is not sent yet. */
  kind: 'today' | 'wrapUp' | 'later';
  title: string;
  /** The date, when the title is a word such as "Today". */
  date?: string;
  /** Set on the first day of each later week. */
  weekLabel?: string;
  tasks: CombinedTask[];
}

const formatDay = (day: dayjs.Dayjs) => day.format('ddd D MMM');

/** One section per day, so the schedule reads like a diary. Today is always listed, even when free. */
export function buildAgenda(
  { overdueTasks, todayTasks, tomorrowTasks, upcomingTasks }: Omit<TaskBuckets, 'unscheduledTasks' | 'waitingTasks'>,
  now = dayjs(),
): AgendaSection[] {
  const sections: AgendaSection[] = [];
  sections.push({ key: 'today', kind: 'today', title: 'Today', date: formatDay(now), tasks: todayTasks });
  if (overdueTasks.length > 0) {
    sections.push({ key: 'wrapUp', kind: 'wrapUp', title: 'To wrap up', tasks: overdueTasks });
  }

  const thisWeek = now.startOf('isoWeek');
  const tomorrow = now.add(1, 'day').format('YYYY-MM-DD');
  let lastWeek = thisWeek;
  for (const task of [...tomorrowTasks, ...upcomingTasks]) {
    const day = dayjs(task.scheduledAt);
    const key = day.format('YYYY-MM-DD');
    const current = sections[sections.length - 1];
    if (current.key === key) {
      current.tasks.push(task);
      continue;
    }
    const week = day.startOf('isoWeek');
    const isNewWeek = !week.isSame(lastWeek, 'day');
    lastWeek = week;
    sections.push({
      key,
      kind: 'later',
      title: key === tomorrow ? 'Tomorrow' : formatDay(day),
      date: key === tomorrow ? formatDay(day) : undefined,
      weekLabel: isNewWeek
        ? week.isSame(thisWeek.add(1, 'week'), 'day')
          ? 'Next week'
          : `${week.format('D MMM')} – ${week.endOf('isoWeek').format('D MMM')}`
        : undefined,
      tasks: [task],
    });
  }
  return sections;
}

/** Midnight means that only the day was chosen. */
export const formatTime = (scheduledAt?: string): string => {
  if (!scheduledAt) return '';
  const time = dayjs(scheduledAt);
  return time.hour() === 0 && time.minute() === 0 ? 'Time TBC' : time.format('h:mm a');
};

const hasTime = (task: CombinedTask) => formatTime(task.scheduledAt) !== 'Time TBC';

/** The visit to go to next: the first one today that has not started. */
export const findNextVisit = (todayTasks: CombinedTask[], now = dayjs()): CombinedTask | undefined =>
  todayTasks.find(task => hasTime(task) && dayjs(task.scheduledAt).isAfter(now));

export const visitsOnDay = (tasks: CombinedTask[], day: dayjs.Dayjs): CombinedTask[] =>
  sortTasks(tasks.filter(task => task.scheduledAt && dayjs(task.scheduledAt).isSame(day, 'day')));

/** Visits from today on in the building of this address, earliest first. */
export function sameBuildingVisits(tasks: CombinedTask[], address?: string, now = dayjs()): CombinedTask[] {
  if (!address) return [];
  const key = buildingKey(address);
  return sortTasks(tasks.filter(task =>
    task.scheduledAt
    && !dayjs(task.scheduledAt).isBefore(now, 'day')
    && buildingKey(task.propertyAddress) === key));
}

/**
 * Times for the next flat in a building that is already being visited: half an hour after the last
 * visit of each day. When that visit has no time yet, only the day is suggested.
 */
export function followUpTimes(tasks: CombinedTask[], address?: string, now = dayjs()): dayjs.Dayjs[] {
  const lastOfDay = new Map<string, dayjs.Dayjs>();
  for (const visit of sameBuildingVisits(tasks, address, now)) {
    const time = dayjs(visit.scheduledAt);
    lastOfDay.set(time.format('YYYY-MM-DD'), hasTime(visit) ? time.add(30, 'minute') : time);
  }
  return Array.from(lastOfDay.values()).filter(time => time.isAfter(now));
}

/** When a visit is, or why it has no time, for places outside the task list. */
export function formatPlannedTime(task: Pick<CombinedTask, 'scheduledAt' | 'waitUntil'>): string {
  if (task.scheduledAt) return `${formatDay(dayjs(task.scheduledAt))}, ${formatTime(task.scheduledAt)}`;
  if (task.waitUntil && dayjs(task.waitUntil).isAfter(dayjs(), 'day')) return `Waiting until ${formatDay(dayjs(task.waitUntil))}`;
  return 'No time yet';
}
