import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';

import { columns, makeIssue, members } from 'test-utils/issues';

import IssueTable from '.';

const issues = [
  makeIssue({
    _id: 'a',
    title: 'Alpha',
    priority: 'low',
    status: 'done',
    completedAt: '2026-01-02T00:00:00.000Z',
    dueDate: '2026-03-01T12:00:00.000Z',
  }),
  makeIssue({ _id: 'b', title: 'Bravo', priority: 'high', status: 'to do' }),
  makeIssue({
    _id: 'c',
    title: 'Charlie',
    priority: 'medium',
    status: 'qa',
    dueDate: '2026-02-01T12:00:00.000Z',
  }),
];

const titles = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('button')[0].textContent);

const setup = (onOpenIssue = jest.fn()) =>
  render(
    <IssueTable
      label="Test issues"
      issues={issues}
      columnsByProject={{ p1: columns }}
      members={members}
      fields={['title', 'status', 'priority', 'dueDate', 'createdAt']}
      defaultSort={{ key: 'status', direction: 'asc' }}
      onOpenIssue={onOpenIssue}
      emptyState={<p>Nothing here</p>}
    />
  );

const header = (name: string) =>
  screen.getByRole('columnheader', { name: new RegExp(name, 'i') });

describe('IssueTable', () => {
  it('starts in board column order and marks the sorted column', () => {
    setup();
    expect(titles()).toEqual(['Bravo', 'Charlie', 'Alpha']);
    expect(header('status')).toHaveAttribute('aria-sort', 'ascending');
    expect(header('priority')).toHaveAttribute('aria-sort', 'none');
  });

  it('sorts by due date both ways with missing due dates last', () => {
    setup();
    fireEvent.click(within(header('due date')).getByRole('button'));
    expect(titles()).toEqual(['Charlie', 'Alpha', 'Bravo']);
    expect(header('due date')).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(within(header('due date')).getByRole('button'));
    expect(titles()).toEqual(['Alpha', 'Charlie', 'Bravo']);
    expect(header('due date')).toHaveAttribute('aria-sort', 'descending');
  });

  it('sorts by priority rank', () => {
    setup();
    fireEvent.click(within(header('priority')).getByRole('button'));
    expect(titles()).toEqual(['Alpha', 'Charlie', 'Bravo']);
    fireEvent.click(within(header('priority')).getByRole('button'));
    expect(titles()).toEqual(['Bravo', 'Charlie', 'Alpha']);
  });

  it('shows column names and a placeholder for missing due dates', () => {
    setup();
    expect(screen.getByText('QA')).toBeInTheDocument();
    expect(screen.getByText('No due date')).toBeInTheDocument();
  });

  it('opens an issue from its title button', () => {
    const onOpenIssue = jest.fn();
    setup(onOpenIssue);
    fireEvent.click(screen.getByRole('button', { name: 'Charlie' }));
    expect(onOpenIssue).toHaveBeenCalledWith(
      expect.objectContaining({ _id: 'c' })
    );
  });

  it('renders the empty state when there are no issues', () => {
    render(
      <IssueTable
        label="Empty"
        issues={[]}
        columnsByProject={{}}
        members={[]}
        fields={['title']}
        defaultSort={{ key: 'title', direction: 'asc' }}
        onOpenIssue={jest.fn()}
        emptyState={<p>Nothing here</p>}
      />
    );
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
