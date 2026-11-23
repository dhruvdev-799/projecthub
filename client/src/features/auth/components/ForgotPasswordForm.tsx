import { Alert, Anchor, Button, Text, TextInput } from '@mantine/core';
import { useForm, zodResolver } from '@mantine/form';
import axios from 'axios';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, MailForward } from 'tabler-icons-react';
import { z } from 'zod';

import { requestPasswordReset } from 'api/auth';

import AuthLayout from './AuthLayout';

const schema = z.object({
  email: z.string().trim().email({ message: 'Enter a valid email address' }),
});

export function ForgotPasswordForm() {
  const form = useForm({
    initialValues: { email: '' },
    validate: zodResolver(schema),
  });
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async ({ email }: { email: string }) => {
    setIsSubmitting(true);
    setError(null);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      const data =
        axios.isAxiosError(err) &&
        (err.response?.data as { message?: string } | undefined);
      setError(
        (data && data.message) ||
          'Something went wrong. Please try again later.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Reset your password">
      {sent ? (
        <Alert
          color="teal"
          icon={<MailForward size={18} />}
          title="Check your email"
          mb={20}
        >
          If an account exists for that email address, we&apos;ve sent a link to
          reset the password. The link expires in 30 minutes and can be used
          once. Remember to check your spam folder.
        </Alert>
      ) : (
        <form
          onSubmit={form.onSubmit((values) => {
            handleSubmit(values).catch(() => undefined);
          })}
        >
          <Text size="sm" color="dimmed" mb={20}>
            Enter the email address you signed up with and we&apos;ll send you a
            link to choose a new password.
          </Text>
          {error && (
            <Alert color="red" icon={<AlertCircle size={18} />} mb={20}>
              {error}
            </Alert>
          )}
          <TextInput
            label="Email"
            type="email"
            autoComplete="email"
            mb={24}
            {...form.getInputProps('email')}
          />
          <Button type="submit" w="100%" size="md" loading={isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
      <Text align="center" mt={24} size="sm">
        <Anchor component={Link} to="/login">
          Back to sign in
        </Anchor>
      </Text>
    </AuthLayout>
  );
}
