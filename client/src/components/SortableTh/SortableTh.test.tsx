import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import SortableTh from '.';

const setup = (sorted: 'asc' | 'desc' | null, onSort: () => void = jest.fn()) => {
  render(
    <table>
      <thead>
        <tr>
          <SortableTh sorted={sorted} onSort={onSort}>
            Name
          </SortableTh>
        </tr>
      </thead>
    </table>
  );
};

describe('SortableTh', () => {
  it('exposes the sort state through aria-sort', () => {
    setup('asc');
    expect(screen.getByRole('columnheader')).toHaveAttribute(
      'aria-sort',
      'ascending'
    );
  });

  it('reports no sort when the column is inactive', () => {
    setup(null);
    expect(screen.getByRole('columnheader')).toHaveAttribute('aria-sort', 'none');
  });

  it('calls onSort when the header button is clicked', () => {
    const onSort = jest.fn();
    setup('desc', onSort);
    fireEvent.click(screen.getByRole('button', { name: /name/i }));
    expect(onSort).toHaveBeenCalledTimes(1);
  });
});
