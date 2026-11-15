import { Paper, SimpleGrid, Text, ThemeIcon } from '@mantine/core';
import React from 'react';
import {
  AlertTriangle,
  CircleCheck,
  Folders,
  Ticket,
  UserCheck,
} from 'tabler-icons-react';

import { ProjectStats } from 'utils/projectStats';

import styles from './SummaryStats.module.css';

type SummaryStatsProps = {
  stats: ProjectStats;
};

function SummaryStats({ stats }: SummaryStatsProps) {
  const completion =
    stats.total === 0 ? 0 : Math.round((stats.completed / stats.total) * 100);

  const items = [
    {
      label: 'Projects',
      value: stats.projects,
      hint: 'Projects you are a member of',
      icon: <Folders size={18} />,
      color: 'violet',
    },
    {
      label: 'Open issues',
      value: stats.open,
      hint: `${stats.total} issues in total`,
      icon: <Ticket size={18} />,
      color: 'indigo',
    },
    {
      label: 'Completed',
      value: stats.completed,
      hint: `${completion}% of all issues`,
      icon: <CircleCheck size={18} />,
      color: 'teal',
    },
    {
      label: 'Overdue',
      value: stats.overdue,
      hint:
        stats.overdue === 0
          ? 'Nothing past its due date'
          : 'Open issues past their due date',
      icon: <AlertTriangle size={18} />,
      color: stats.overdue > 0 ? 'red' : 'gray',
    },
    {
      label: 'Assigned to you',
      value: stats.assignedOpen,
      hint: 'Open issues you are working on',
      icon: <UserCheck size={18} />,
      color: 'grape',
    },
  ];

  return (
    <SimpleGrid
      cols={5}
      spacing="md"
      breakpoints={[
        { maxWidth: 1400, cols: 3 },
        { maxWidth: 900, cols: 2 },
        { maxWidth: 280, cols: 1 },
      ]}
    >
      {items.map((item) => (
        <Paper key={item.label} withBorder radius="md" p="md" shadow="xs">
          <div className={styles.top}>
            <Text size="sm" weight={600} color="dimmed">
              {item.label}
            </Text>
            <ThemeIcon variant="light" color={item.color} radius="md" size={30}>
              {item.icon}
            </ThemeIcon>
          </div>
          <Text className={styles.value}>{item.value}</Text>
          <Text size="xs" color="dimmed">
            {item.hint}
          </Text>
        </Paper>
      ))}
    </SimpleGrid>
  );
}

export default SummaryStats;
