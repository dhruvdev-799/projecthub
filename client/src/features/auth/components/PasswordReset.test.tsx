import { fireEvent, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { customAxios } from 'lib/axios';
import { renderWithProviders } from 'test-utils/render';

import { ForgotPasswordForm } from './ForgotPasswordForm';
import { ResetPasswordForm, resetPasswordSchema } from './ResetPasswordForm';

jest.mock('lib/axios', () => ({
  customAxios: { get: jest.fn(), post: jest.fn() },
}));
// AuthLayout redirects signed-in users; tests run signed out
jest.mock('api/users/getUser', () => ({
  useGetUser: () => ({ data: undefined, isLoading: false }),
}));

const mockedAxios = customAxios as unknown as { post: jest.Mock };
const TOKEN = 'a'.repeat(64);

describe('resetPasswordSchema', () => {
  it('requires 8+ characters and matching passwords', () => {
    expect(
      resetPasswordSchema.safeParse({
        password: 'short',
        confirmPassword: 'short',
      }).success
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        password: 'long-enough',
        confirmPassword: 'different!',
      }).success
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        password: 'long-enough',
        confirmPassword: 'long-enough',
      }).success
    ).toBe(true);
  });
});

describe('ForgotPasswordForm', () => {
  afterEach(() => jest.clearAllMocks());

  it('validates the email and shows a generic confirmation', async () => {
    mockedAxios.post.mockResolvedValue({ data: { message: 'ok' } });
    renderWithProviders(<ForgotPasswordForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(
      await screen.findByText('Enter a valid email address')
    ).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ana@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        '/users/password-reset/request',
        {
          email: 'ana@example.com',
        }
      )
    );
    expect(await screen.findByText('Check your email')).toBeInTheDocument();
    expect(
      screen.getByText(/If an account exists for that email address/)
    ).toBeInTheDocument();
  });
});

describe('ResetPasswordForm', () => {
  afterEach(() => jest.clearAllMocks());

  const renderReset = (token = TOKEN) =>
    renderWithProviders(<ResetPasswordForm />, {
      route: `/reset-password?token=${token}`,
      path: '/reset-password',
    });

  it('removes the token from the address bar and resets the password', async () => {
    mockedAxios.post.mockResolvedValue({ data: { message: 'done' } });
    renderReset();
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/reset-password$/
      )
    );
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'new-password-1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'new-password-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        '/users/password-reset/confirm',
        {
          token: TOKEN,
          password: 'new-password-1',
        }
      )
    );
    expect(await screen.findByText('Password updated')).toBeInTheDocument();
  });

  it('shows mismatch errors without calling the API', async () => {
    renderReset();
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'new-password-1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'something-else' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(
      await screen.findByText('Passwords do not match')
    ).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('explains when a link is invalid or expired', async () => {
    mockedAxios.post.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          message:
            'This reset link is invalid or has expired. Please request a new one.',
        },
      },
    });
    renderReset();
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'new-password-1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'new-password-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(
      await screen.findByText(/invalid or has expired/)
    ).toBeInTheDocument();
  });

  it('rejects malformed links up front', () => {
    renderReset('not-a-token');
    expect(
      screen.getByText(/This reset link is incomplete or invalid/)
    ).toBeInTheDocument();
  });
});
