import { Text } from '@mantine/core';
import React from 'react';

import styles from './MainHeading.module.css';

type MainHeadingProps = {
  title: string;
  // One-line explanation of what the page is for
  description?: React.ReactNode;
  // Primary page actions, shown on the right (stacked on small screens)
  actions?: React.ReactNode;
};

/** Page title with an optional description and primary actions. */
function MainHeading({ title, description, actions }: MainHeadingProps) {
  return (
    <div className={styles.header}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        {description && (
          <Text size="sm" color="dimmed" className={styles.description}>
            {description}
          </Text>
        )}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}

export default MainHeading;
