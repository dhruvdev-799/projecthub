import { Text, Tooltip } from '@mantine/core';
import dayjs from 'dayjs';
import React from 'react';
import { Calendar } from 'tabler-icons-react';

import {
  DUE_DATE_STATE_LABELS,
  DueDateState,
  formatDate,
  getDueDateState,
} from 'utils/dueDate';

import styles from './DueDateLabel.module.css';

type DueDateLabelProps = {
  dueDate: string | undefined;
  // Completed issues are never shown as overdue
  isCompleted: boolean;
  // Short "12 Nov" form with an icon, for cards
  compact?: boolean;
};

const stateClass: Record<DueDateState, string> = {
  overdue: styles.overdue,
  today: styles.today,
  soon: styles.soon,
  upcoming: styles.upcoming,
};

/** Displays an issue's due date, highlighting overdue and upcoming ones. */
function DueDateLabel({ dueDate, isCompleted, compact }: DueDateLabelProps) {
  if (!dueDate) {
    if (compact) return null;
    return (
      <Text span size="sm" color="dimmed">
        No due date
      </Text>
    );
  }

  const state = getDueDateState(dueDate, isCompleted);
  const label = compact
    ? dayjs(dueDate).format(
        dayjs(dueDate).isSame(dayjs(), 'year') ? 'D MMM' : 'D MMM YYYY'
      )
    : formatDate(dueDate);
  const description = `Due ${formatDate(dueDate)}${
    state && state !== 'upcoming' ? ` (${DUE_DATE_STATE_LABELS[state]})` : ''
  }${isCompleted ? ' (completed)' : ''}`;

  return (
    <Tooltip label={description} withArrow openDelay={300}>
      <span
        className={`${styles.label} ${compact ? styles.compact : ''} ${
          state ? stateClass[state] : styles.completed
        }`}
        aria-label={description}
      >
        {compact && <Calendar size={14} aria-hidden="true" />}
        {label}
        {!compact && (state === 'overdue' || state === 'today') && (
          <span className={styles.badge}>{DUE_DATE_STATE_LABELS[state]}</span>
        )}
      </span>
    </Tooltip>
  );
}

export default DueDateLabel;
