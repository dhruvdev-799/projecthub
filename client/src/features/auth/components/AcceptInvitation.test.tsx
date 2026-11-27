import { fireEvent, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { customAxios } from 'lib/axios';
import { renderWithProviders } from 'test-utils/render';

import { AcceptInvitationForm } from './AcceptInvitationForm';

jest.mock('lib/axios', () => ({
  customAxios: { get: jest.fn(), post: jest.fn() },
}));
// AuthLayout redirects signed-in users; tests run signed out
jest.mock('api/users/getUser', () => ({
  useGetUser: () => ({ data: undefined, isLoading: false }),
}));

const mockedAxios = customAxios as unknown as {
  get: jest.Mock;
  post: jest.Mock;
};
const TOKEN = 'c'.repeat(64);

const preview = {
  organization: 'Acme Ltd',
  invitedBy: 'Grace Hopper',
  firstName: 'Alan',
  lastName: 'Turing',
  email: 'alan@example.com',
  role: 'project manager',
  expiresAt: '2030-01-04T10:00:00.000Z',
};

const renderPage = (token = TOKEN) =>
  renderWithProviders(<AcceptInvitationForm />, {
    route: `/invite?token=${token}`,
    path: '/invite',
  });

afterEach(() => jest.clearAllMocks());

describe('AcceptInvitationForm', () => {
  it('shows the invitation, hides the token and activates the account', async () => {
    mockedAxios.get.mockResolvedValue({ data: preview });
    mockedAxios.post.mockResolvedValue({
      data: { message: 'ok', email: 'alan@example.com' },
    });
    renderPage();

    expect(await screen.findByText('Acme Ltd')).toBeInTheDocument();
    expect(screen.getByText(/Grace Hopper invited you/)).toBeInTheDocument();
    expect(screen.getByText('Project Manager')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('alan@example.com');
    expect(mockedAxios.get).toHaveBeenCalledWith(`/invitations/${TOKEN}`);
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/invite$/)
    );

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'turing-pass-1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'turing-pass-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Activate account' }));
    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        `/invitations/${TOKEN}/accept`,
        { password: 'turing-pass-1' }
      )
    );
    expect(await screen.findByText('Account activated')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/login$/)
    );
  });

  it('checks the passwords match before calling the API', async () => {
    mockedAxios.get.mockResolvedValue({ data: preview });
    renderPage();
    await screen.findByText('Acme Ltd');
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'turing-pass-1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'different-pass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Activate account' }));
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('explains expired, used or revoked links from the server', async () => {
    mockedAxios.get.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 410,
        data: { message: 'This invitation has expired. Ask your admin to resend it.' },
      },
    });
    renderPage();
    expect(
      await screen.findByText("This invitation can't be used")
    ).toBeInTheDocument();
    expect(screen.getByText(/has expired/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Activate account' })
    ).not.toBeInTheDocument();
  });

  it('rejects malformed links without calling the API', () => {
    renderPage('not-a-token');
    expect(
      screen.getByText(/invitation link is incomplete or invalid/)
    ).toBeInTheDocument();
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});
