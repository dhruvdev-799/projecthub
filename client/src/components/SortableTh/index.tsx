import { UnstyledButton } from '@mantine/core';
import React from 'react';
import { ChevronDown, ChevronUp, Selector } from 'tabler-icons-react';

import { SortDirection } from 'utils/sortItems';

import styles from './SortableTh.module.css';

type SortableThProps = {
  children: string;
  sorted: SortDirection | null;
  onSort: () => void;
  className?: string;
};

const ARIA_SORT = {
  asc: 'ascending',
  desc: 'descending',
} as const;

/** Table header cell that toggles sorting and shows the current direction. */
function SortableTh({ children, sorted, onSort, className }: SortableThProps) {
  let Icon = Selector;
  if (sorted === 'asc') Icon = ChevronUp;
  if (sorted === 'desc') Icon = ChevronDown;

  let nextLabel = 'ascending';
  if (sorted === 'asc') nextLabel = 'descending';

  return (
    <th className={className} aria-sort={sorted ? ARIA_SORT[sorted] : 'none'}>
      <UnstyledButton
        onClick={onSort}
        className={
          sorted ? `${styles.button} ${styles.active}` : styles.button
        }
        title={`Sort by ${children.toLowerCase()} (${nextLabel})`}
      >
        <span>{children}</span>
        <Icon size={14} className={styles.icon} aria-hidden="true" />
      </UnstyledButton>
    </th>
  );
}

export default SortableTh;
