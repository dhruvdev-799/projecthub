import { Alert, Anchor, Button, PasswordInput, Text } from '@mantine/core';
import { useForm, zodResolver } from '@mantine/form';
import axios from 'axios';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Check } from 'tabler-icons-react';
import { z } from 'zod';

import { confirmPasswordReset } from 'api/auth';

import AuthLayout from './AuthLayout';

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, { message: 'Use at least 8 characters' })
      .max(128, { message: 'Use at most 128 characters' }),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

export function ResetPasswordForm() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // Read the token once, then remove it from the address bar so it is not
  // kept in browser history or sent in Referer headers
  const [token] = useState(() => searchParams.get('token') ?? '');
  useEffect(() => {
    if (searchParams.has('token')) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const form = useForm({
    initialValues: { password: '', confirmPassword: '' },
    validate: zodResolver(resetPasswordSchema),
  });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const tokenLooksValid = TOKEN_PATTERN.test(token);

  const handleSubmit = async ({ password }: { password: string }) => {
    setIsSubmitting(true);
    setError(null);
    try {
      await confirmPasswordReset(token, password);
      setDone(true);
    } catch (err) {
      const data =
        axios.isAxiosError(err) &&
        (err.response?.data as { message?: string } | undefined);
      setError(
        (data && data.message) ||
          'This reset link is invalid or has expired. Please request a new one.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (done) {
    return (
      <AuthLayout title="Password updated">
        <Alert color="teal" icon={<Check size={18} />} mb={24}>
          Your password has been reset and you have been signed out on other
          devices. Sign in with your new password.
        </Alert>
        <Button w="100%" size="md" onClick={() => navigate('/login')}>
          Sign in
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password">
      {!tokenLooksValid ? (
        <Alert color="red" icon={<AlertCircle size={18} />} mb={20}>
          This reset link is incomplete or invalid. Request a new link and use
          the newest email you receive.
        </Alert>
      ) : (
        <form
          onSubmit={form.onSubmit((values) => {
            handleSubmit(values).catch(() => undefined);
          })}
        >
          {error && (
            <Alert color="red" icon={<AlertCircle size={18} />} mb={20}>
              {error}
            </Alert>
          )}
          <PasswordInput
            label="New password"
            description="At least 8 characters"
            autoComplete="new-password"
            mb={16}
            {...form.getInputProps('password')}
          />
          <PasswordInput
            label="Confirm new password"
            autoComplete="new-password"
            mb={24}
            {...form.getInputProps('confirmPassword')}
          />
          <Button type="submit" w="100%" size="md" loading={isSubmitting}>
            Reset password
          </Button>
        </form>
      )}
      <Text align="center" mt={24} size="sm">
        <Anchor component={Link} to="/forgot-password">
          Request a new link
        </Anchor>
        {' · '}
        <Anchor component={Link} to="/login">
          Back to sign in
        </Anchor>
      </Text>
    </AuthLayout>
  );
}
