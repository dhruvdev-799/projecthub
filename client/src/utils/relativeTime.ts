import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

/** "5 minutes ago", with the full date for tooltips via formatDateTime. */
export const fromNow = (value: string | Date) => dayjs(value).fromNow();

export const formatDateTime = (value: string | Date) =>
  dayjs(value).format('D MMM YYYY, HH:mm');
