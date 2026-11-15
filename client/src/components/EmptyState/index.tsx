import { Stack, Text } from '@mantine/core';
import React from 'react';

type EmptyStateProps = {
  icon: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
};

/** Consistent "nothing here yet" message with an optional next action. */
function EmptyState({
  icon,
  title,
  description,
  action,
  compact,
}: EmptyStateProps) {
  return (
    <Stack align="center" spacing={6} py={compact ? 16 : 32} px={16}>
      <div style={{ color: '#868e96' }} aria-hidden="true">
        {icon}
      </div>
      <Text align="center" weight={600} color="dark.4">
        {title}
      </Text>
      {description && (
        <Text align="center" size="sm" color="dimmed" maw={420}>
          {description}
        </Text>
      )}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </Stack>
  );
}

export default EmptyState;
