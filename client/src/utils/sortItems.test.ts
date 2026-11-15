import { compareValues, rankBy, sortItems, toTimestamp } from './sortItems';

type Row = { id: number; value: string | number | Date | null | undefined };

const ids = (rows: Row[]) => rows.map((row) => row.id);
const byValue = (row: Row) => row.value;

describe('sortItems', () => {
  it('sorts strings case-insensitively in both directions', () => {
    const rows: Row[] = [
      { id: 1, value: 'banana' },
      { id: 2, value: 'Apple' },
      { id: 3, value: 'cherry' },
    ];
    expect(ids(sortItems(rows, byValue, 'asc'))).toEqual([2, 1, 3]);
    expect(ids(sortItems(rows, byValue, 'desc'))).toEqual([3, 1, 2]);
  });

  it('uses natural ordering for numbers inside strings', () => {
    const rows: Row[] = [
      { id: 1, value: 'Item 10' },
      { id: 2, value: 'Item 2' },
      { id: 3, value: 'Item 1' },
    ];
    expect(ids(sortItems(rows, byValue, 'asc'))).toEqual([3, 2, 1]);
  });

  it('sorts numbers numerically, not lexically', () => {
    const rows: Row[] = [
      { id: 1, value: 10 },
      { id: 2, value: 9 },
      { id: 3, value: 100 },
    ];
    expect(ids(sortItems(rows, byValue, 'asc'))).toEqual([2, 1, 3]);
    expect(ids(sortItems(rows, byValue, 'desc'))).toEqual([3, 1, 2]);
  });

  it('sorts dates chronologically', () => {
    const rows: Row[] = [
      { id: 1, value: new Date('2024-05-01') },
      { id: 2, value: new Date('2023-01-01') },
      { id: 3, value: new Date('2025-12-31') },
    ];
    expect(ids(sortItems(rows, byValue, 'asc'))).toEqual([2, 1, 3]);
  });

  it('always places empty values last, in either direction', () => {
    const rows: Row[] = [
      { id: 1, value: null },
      { id: 2, value: 'b' },
      { id: 3, value: '   ' },
      { id: 4, value: 'a' },
      { id: 5, value: undefined },
      { id: 6, value: new Date('invalid') },
      { id: 7, value: Number.NaN },
    ];
    expect(ids(sortItems(rows, byValue, 'asc'))).toEqual([4, 2, 1, 3, 5, 6, 7]);
    expect(ids(sortItems(rows, byValue, 'desc'))).toEqual([2, 4, 1, 3, 5, 6, 7]);
  });

  it('is stable for equal values', () => {
    const rows: Row[] = [
      { id: 1, value: 'same' },
      { id: 2, value: 'SAME' },
      { id: 3, value: 'same' },
    ];
    expect(ids(sortItems(rows, byValue, 'asc'))).toEqual([1, 2, 3]);
    expect(ids(sortItems(rows, byValue, 'desc'))).toEqual([1, 2, 3]);
  });

  it('does not mutate the input array', () => {
    const rows: Row[] = [
      { id: 1, value: 'b' },
      { id: 2, value: 'a' },
    ];
    sortItems(rows, byValue, 'asc');
    expect(ids(rows)).toEqual([1, 2]);
  });

  it('handles empty input', () => {
    expect(sortItems([], byValue, 'asc')).toEqual([]);
  });
});

describe('compareValues', () => {
  it('falls back to string comparison for mixed types', () => {
    expect(compareValues('10', 9)).toBeGreaterThan(0);
  });
});

describe('rankBy', () => {
  const priority = rankBy(['low', 'medium', 'high']);

  it('returns the position in the given order', () => {
    expect(priority('low')).toBe(0);
    expect(priority('HIGH')).toBe(2);
  });

  it('treats unknown or missing values as empty', () => {
    expect(priority('urgent')).toBeUndefined();
    expect(priority(undefined)).toBeUndefined();
    expect(priority('')).toBeUndefined();
  });

  it('sorts priorities by rank rather than alphabetically', () => {
    const rows = [
      { id: 1, priority: 'medium' },
      { id: 2, priority: 'high' },
      { id: 3, priority: 'low' },
    ];
    const sorted = sortItems(rows, (row) => priority(row.priority), 'asc');
    expect(sorted.map((row) => row.priority)).toEqual(['low', 'medium', 'high']);
  });
});

describe('toTimestamp', () => {
  it('converts ISO strings and handles missing values', () => {
    expect(toTimestamp('2024-01-01T00:00:00.000Z')).toBe(1704067200000);
    expect(toTimestamp(undefined)).toBeUndefined();
    expect(Number.isNaN(toTimestamp('not a date'))).toBe(true);
  });
});
