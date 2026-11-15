import { act, renderHook } from '@testing-library/react';

import { useSortableData } from './useSortableData';

type Member = { name: string; joined: number };

const members: Member[] = [
  { name: 'Charlie', joined: 2 },
  { name: 'alice', joined: 3 },
  { name: 'Bob', joined: 1 },
];

const accessors = {
  name: (member: Member) => member.name,
  joined: (member: Member) => member.joined,
};

describe('useSortableData', () => {
  it('applies the default sort', () => {
    const { result } = renderHook(() =>
      useSortableData(members, accessors, { key: 'name', direction: 'asc' })
    );
    expect(result.current.sortedItems.map((m) => m.name)).toEqual([
      'alice',
      'Bob',
      'Charlie',
    ]);
    expect(result.current.getSortDirection('name')).toBe('asc');
    expect(result.current.getSortDirection('joined')).toBeNull();
  });

  it('toggles direction on the same column and resets to ascending on a new one', () => {
    const { result } = renderHook(() =>
      useSortableData(members, accessors, { key: 'name', direction: 'asc' })
    );

    act(() => result.current.requestSort('name'));
    expect(result.current.sort).toEqual({ key: 'name', direction: 'desc' });
    expect(result.current.sortedItems.map((m) => m.name)).toEqual([
      'Charlie',
      'Bob',
      'alice',
    ]);

    act(() => result.current.requestSort('joined'));
    expect(result.current.sort).toEqual({ key: 'joined', direction: 'asc' });
    expect(result.current.sortedItems.map((m) => m.joined)).toEqual([1, 2, 3]);
  });

  it('re-sorts when the (filtered) items change while keeping the sort', () => {
    const { result, rerender } = renderHook(
      ({ items }) =>
        useSortableData(items, accessors, { key: 'joined', direction: 'desc' }),
      { initialProps: { items: members } }
    );
    expect(result.current.sortedItems.map((m) => m.joined)).toEqual([3, 2, 1]);

    rerender({ items: members.filter((m) => m.name !== 'alice') });
    expect(result.current.sortedItems.map((m) => m.name)).toEqual([
      'Charlie',
      'Bob',
    ]);
  });
});
