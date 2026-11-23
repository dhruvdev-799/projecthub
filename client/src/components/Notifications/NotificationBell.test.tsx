import { fireEvent, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { customAxios } from 'lib/axios';
import { renderWithProviders } from 'test-utils/render';

import NotificationBell from './NotificationBell';

jest.mock('lib/axios', () => ({
  customAxios: { get: jest.fn(), patch: jest.fn() },
}));

const mockedAxios = customAxios as unknown as {
  get: jest.Mock;
  patch: jest.Mock;
};

const notification = {
  _id: 'n1',
  type: 'issue_commented',
  actor: { _id: 'u2', firstName: 'Ana', lastName: 'Lee' },
  issue: 'issue1',
  project: 'project1',
  issueTitle: 'Login bug',
  message: 'Ana Lee commented on “Login bug”: looks fixed',
  read: false,
  createdAt: new Date().toISOString(),
};

describe('NotificationBell', () => {
  beforeEach(() => {
    mockedAxios.get.mockImplementation((url: string) => {
      if (url === '/notifications/unread-count') {
        return Promise.resolve({ data: { count: 1 } });
      }
      return Promise.resolve({
        data: { data: [notification], unreadCount: 1, nextCursor: null },
      });
    });
    mockedAxios.patch.mockResolvedValue({
      data: { ...notification, read: true },
    });
  });

  afterEach(() => jest.clearAllMocks());

  it('shows the unread count in an accessible label', async () => {
    renderWithProviders(<NotificationBell />);
    expect(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' })
    ).toBeInTheDocument();
  });

  it('lists notifications, marks one read and opens its issue', async () => {
    renderWithProviders(<NotificationBell />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' })
    );
    const item = await screen.findByRole('button', {
      name: /Unread: Ana Lee commented on “Login bug”/,
    });
    fireEvent.click(item);
    await waitFor(() =>
      expect(mockedAxios.patch).toHaveBeenCalledWith('/notifications/n1/read')
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/projects/project1?selectedIssue=issue1'
    );
  });

  it('marks all notifications as read', async () => {
    renderWithProviders(<NotificationBell />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' })
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /Mark all as read/ })
    );
    await waitFor(() =>
      expect(mockedAxios.patch).toHaveBeenCalledWith('/notifications/read-all')
    );
  });

  it('shows an empty state when there are no notifications', async () => {
    mockedAxios.get.mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === '/notifications/unread-count'
            ? { count: 0 }
            : { data: [], unreadCount: 0, nextCursor: null },
      })
    );
    renderWithProviders(<NotificationBell />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Notifications, none unread' })
    );
    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
  });
});
