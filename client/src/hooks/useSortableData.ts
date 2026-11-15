import { useCallback, useMemo, useState } from 'react';

import { SortAccessor, SortDirection, sortItems } from 'utils/sortItems';

export type SortState<K extends string> = {
  key: K;
  direction: SortDirection;
};

/**
 * Client-side table sorting. `accessors` maps each sortable column key to a
 * function that extracts its value; keep it referentially stable (define it
 * outside the component or memoise it). Clicking the active column toggles
 * between ascending and descending; clicking another column sorts it
 * ascending.
 */
export const useSortableData = <
  T,
  A extends Record<string, SortAccessor<T>>,
  K extends Extract<keyof A, string> = Extract<keyof A, string>
>(
  items: T[],
  accessors: A,
  // Sort keys are inferred from `accessors` only
  defaultSort: SortState<Extract<keyof A, string>>
) => {
  const [sort, setSort] = useState<SortState<K>>(defaultSort as SortState<K>);

  const sortedItems = useMemo(
    () => sortItems(items, accessors[sort.key], sort.direction),
    [items, accessors, sort]
  );

  const requestSort = useCallback((key: K) => {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' }
    );
  }, []);

  const getSortDirection = (key: K): SortDirection | null =>
    sort.key === key ? sort.direction : null;

  return { sortedItems, sort, requestSort, getSortDirection };
};
