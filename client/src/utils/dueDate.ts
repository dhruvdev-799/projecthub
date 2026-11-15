import dayjs from 'dayjs';

export type DueDateState = 'overdue' | 'today' | 'soon' | 'upcoming';

/** Days ahead that count as "due soon". */
export const DUE_SOON_DAYS = 2;

/** Same format the issue modal already uses for dates. */
export const DATE_FORMAT = 'D MMM YYYY';

export const formatDate = (value: string | Date) =>
  dayjs(value).format(DATE_FORMAT);

/**
 * Urgency of a due date relative to `now`. Completed issues and issues
 * without a due date have no state.
 */
export const getDueDateState = (
  dueDate: string | undefined | null,
  isCompleted: boolean,
  now: Date = new Date()
): DueDateState | null => {
  if (!dueDate || isCompleted) return null;
  const due = dayjs(dueDate);
  if (!due.isValid()) return null;
  const today = dayjs(now).startOf('day');
  const diff = due.startOf('day').diff(today, 'day');
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff <= DUE_SOON_DAYS) return 'soon';
  return 'upcoming';
};

export const DUE_DATE_STATE_LABELS: Record<DueDateState, string> = {
  overdue: 'Overdue',
  today: 'Due today',
  soon: 'Due soon',
  upcoming: 'Upcoming',
};
