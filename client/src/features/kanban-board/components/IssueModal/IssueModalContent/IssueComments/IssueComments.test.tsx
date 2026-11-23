import { fireEvent, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { customAxios } from 'lib/axios';
import { renderWithProviders } from 'test-utils/render';

import IssueComments, { validateComment } from '.';

jest.mock('lib/axios', () => ({
  customAxios: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedAxios = customAxios as unknown as Record<
  'get' | 'post' | 'patch' | 'delete',
  jest.Mock
>;

const comment = (id: string, body: string, canEdit: boolean) => ({
  _id: id,
  issue: 'i1',
  body,
  author: { _id: 'u1', firstName: 'Ana', lastName: 'Lee' },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  canEdit,
  canDelete: canEdit,
});

describe('validateComment', () => {
  it('rejects empty and overly long comments', () => {
    expect(validateComment('   ')).toBe('Comment cannot be empty');
    expect(validateComment('x'.repeat(5001))).toMatch(/5000 characters/);
    expect(validateComment('Looks good')).toBeNull();
  });
});

describe('IssueComments', () => {
  afterEach(() => jest.clearAllMocks());

  it('shows an empty state and prevents posting blank comments', async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });
    renderWithProviders(<IssueComments issueId="i1" />);
    expect(await screen.findByText('No comments yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
    expect(
      await screen.findByText('Comment cannot be empty')
    ).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('posts a comment and shows it in the thread', async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });
    mockedAxios.post.mockResolvedValue({
      data: comment('c1', 'Ship it', true),
    });
    renderWithProviders(<IssueComments issueId="i1" />);
    await screen.findByText('No comments yet');
    fireEvent.change(screen.getByRole('textbox', { name: 'Write a comment' }), {
      target: { value: '  Ship it  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith('/issues/i1/comments', {
        body: 'Ship it',
      })
    );
    expect(await screen.findByText('Ship it')).toBeInTheDocument();
    expect(screen.getByText('Ana Lee')).toBeInTheDocument();
  });

  it('lists comments in order and only offers actions where allowed', async () => {
    mockedAxios.get.mockResolvedValue({
      data: [comment('c1', 'First', false), comment('c2', 'Second', true)],
    });
    renderWithProviders(<IssueComments issueId="i1" />);
    const items = await screen.findAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('First'),
      expect.stringContaining('Second'),
    ]);
    expect(
      screen.getAllByRole('button', { name: /Actions for comment by Ana Lee/ })
    ).toHaveLength(1);
  });

  it('shows an error state with retry', async () => {
    mockedAxios.get.mockRejectedValue(new Error('network'));
    renderWithProviders(<IssueComments issueId="i1" />);
    expect(
      await screen.findByText('Comments could not be loaded.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
