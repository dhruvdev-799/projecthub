export type SortDirection = 'asc' | 'desc';
export type SortValue = string | number | Date | null | undefined;
export type SortAccessor<T> = (item: T) => SortValue;

const isEmpty = (value: SortValue): value is null | undefined =>
  value === null ||
  value === undefined ||
  (typeof value === 'string' && value.trim() === '') ||
  (typeof value === 'number' && Number.isNaN(value)) ||
  (value instanceof Date && Number.isNaN(value.getTime()));

const collator = new Intl.Collator(undefined, {
  sensitivity: 'base',
  numeric: true,
});

const toComparable = (value: string | number | Date) =>
  value instanceof Date ? value.getTime() : value;

/** Compares two non-empty values of possibly different types. */
export const compareValues = (
  a: string | number | Date,
  b: string | number | Date
) => {
  const left = toComparable(a);
  const right = toComparable(b);
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }
  return collator.compare(String(left), String(right));
};

/**
 * Returns a sorted copy of `items`. Strings compare case-insensitively and
 * numerically ("Item 2" < "Item 10"), numbers and dates by value. Empty
 * values (null, undefined, blank strings, invalid dates) always sort last in
 * either direction. Equal values keep their original relative order.
 */
export const sortItems = <T>(
  items: T[],
  accessor: SortAccessor<T>,
  direction: SortDirection
): T[] => {
  const factor = direction === 'asc' ? 1 : -1;

  return items
    .map((item, index) => ({ item, index, value: accessor(item) }))
    .sort((a, b) => {
      const aEmpty = isEmpty(a.value);
      const bEmpty = isEmpty(b.value);
      if (aEmpty && bEmpty) return a.index - b.index;
      if (aEmpty) return 1;
      if (bEmpty) return -1;

      const result = compareValues(
        a.value as string | number | Date,
        b.value as string | number | Date
      );
      return result !== 0 ? result * factor : a.index - b.index;
    })
    .map(({ item }) => item);
};

/**
 * Accessor helper for enum-like fields with a meaningful order, e.g.
 * rankBy(['low', 'medium', 'high']). Unknown values are treated as empty.
 */
export const rankBy =
  (order: readonly string[]) =>
  (value: string | undefined | null): number | undefined => {
    if (!value) return undefined;
    const index = order.indexOf(value.toLowerCase());
    return index === -1 ? undefined : index;
  };

/** Accessor helper for ISO date strings; invalid or missing dates are empty. */
export const toTimestamp = (value: string | Date | undefined | null) =>
  value ? new Date(value).getTime() : undefined;
