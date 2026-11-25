import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import React from 'react';

import { Invitation } from 'api/organizations/invitations';
import { customAxios } from 'lib/axios';
import { renderWithProviders } from 'test-utils/render';

import InvitationsTable from './InvitationsTable';
import InviteMemberModal from './InviteMemberModal';

jest.mock('lib/axios', () => ({
  customAxios: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedAxios = customAxios as unknown as Record<
  'get' | 'post' | 'delete',
  jest.Mock
>;

const invitation = (
  id: string,
  status: Invitation['status'],
  extra: Partial<Invitation> = {}
): Invitation => ({
  _id: id,
  email: `${id}@example.com`,
  firstName: 'Ada',
  lastName: id.toUpperCase(),
  role: 'member',
  projects: [],
  status,
  expiresAt: '2030-01-04T10:00:00.000Z',
  lastSentAt: '2030-01-01T10:00:00.000Z',
  sendCount: 1,
  createdAt: '2030-01-01T10:00:00.000Z',
  ...extra,
});

afterEach(() => jest.clearAllMocks());

describe('InviteMemberModal', () => {
  const renderModal = () =>
    renderWithProviders(
      <InviteMemberModal
        opened
        onClose={jest.fn()}
        orgId="o1"
        projects={[{ value: 'p1', label: 'Website' }]}
      />
    );

  it('requires a name and a valid email', async () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));
    expect(await screen.findByText('Enter a first name')).toBeInTheDocument();
    expect(screen.getByText('Enter a last name')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('sends the invitation and shows the development link when provided', async () => {
    const link = `http://localhost:3000/invite?token=${'b'.repeat(64)}`;
    mockedAxios.post.mockResolvedValue({
      data: {
        invitation: invitation('ada', 'pending', { email: 'ada@example.com' }),
        devInviteLink: link,
      },
    });
    renderModal();
    fireEvent.change(screen.getByLabelText(/First name/), {
      target: { value: 'Ada' },
    });
    fireEvent.change(screen.getByLabelText(/Last name/), {
      target: { value: 'Lovelace' },
    });
    fireEvent.change(screen.getByLabelText(/^Email/), {
      target: { value: ' ada@example.com ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        '/organizations/o1/invitations',
        {
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: 'ada@example.com',
          role: 'member',
          position: undefined,
          projectIds: [],
        }
      )
    );
    expect(await screen.findByText('Invitation Sent')).toBeInTheDocument();
    expect(screen.getByText(/No account exists until Ada accepts it/)).toBeInTheDocument();
    expect(screen.getByTestId('dev-invite-link')).toHaveAttribute('href', link);
  });

  it('shows why an invitation was refused', async () => {
    mockedAxios.post.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 409,
        data: {
          message:
            'There is already a pending invitation for this email. Resend it instead.',
        },
      },
    });
    renderModal();
    fireEvent.change(screen.getByLabelText(/First name/), {
      target: { value: 'Ada' },
    });
    fireEvent.change(screen.getByLabelText(/Last name/), {
      target: { value: 'L' },
    });
    fireEvent.change(screen.getByLabelText(/^Email/), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));
    expect(
      await screen.findByText(/already a pending invitation/)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('dev-invite-link')).not.toBeInTheDocument();
  });
});

describe('InvitationsTable', () => {
  it('shows each status and only offers actions on open invitations', () => {
    renderWithProviders(
      <InvitationsTable
        orgId="o1"
        invitations={[
          invitation('pen', 'pending'),
          invitation('exp', 'expired'),
          invitation('acc', 'accepted', { acceptedAt: '2030-01-02T00:00:00Z' }),
          invitation('rev', 'revoked', { revokedAt: '2030-01-02T00:00:00Z' }),
        ]}
      />
    );
    const table = screen.getByRole('table', { name: 'Invitations' });
    ['Pending', 'Expired', 'Accepted', 'Revoked'].forEach((label) =>
      expect(within(table).getByText(label)).toBeInTheDocument()
    );
    expect(
      screen.getAllByRole('button', { name: /^Resend invitation/ })
    ).toHaveLength(2);
    expect(
      screen.getAllByRole('button', { name: /^Revoke invitation/ })
    ).toHaveLength(2);
    expect(
      screen.queryByRole('button', { name: 'Resend invitation to acc@example.com' })
    ).not.toBeInTheDocument();
  });

  it('resends and reports the new development link', async () => {
    const onDevLink = jest.fn();
    mockedAxios.post.mockResolvedValue({
      data: { invitation: invitation('exp', 'pending'), devInviteLink: 'http://x/invite?token=1' },
    });
    renderWithProviders(
      <InvitationsTable
        orgId="o1"
        invitations={[invitation('exp', 'expired')]}
        onDevLink={onDevLink}
      />
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Resend invitation to exp@example.com' })
    );
    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        '/organizations/o1/invitations/exp/resend'
      )
    );
    await waitFor(() =>
      expect(onDevLink).toHaveBeenCalledWith('http://x/invite?token=1')
    );
  });

  it('revokes only after confirmation', async () => {
    mockedAxios.delete.mockResolvedValue({
      data: invitation('pen', 'revoked'),
    });
    renderWithProviders(
      <InvitationsTable orgId="o1" invitations={[invitation('pen', 'pending')]} />
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Revoke invitation to pen@example.com' })
    );
    expect(await screen.findByText('Revoke invitation?')).toBeInTheDocument();
    expect(mockedAxios.delete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke invitation' }));
    await waitFor(() =>
      expect(mockedAxios.delete).toHaveBeenCalledWith(
        '/organizations/o1/invitations/pen'
      )
    );
  });
});
