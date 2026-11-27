import {
  Alert,
  Anchor,
  Button,
  Loader,
  PasswordInput,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm, zodResolver } from '@mantine/form';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Check } from 'tabler-icons-react';

import { acceptInvitation, getInvitationPreview } from 'api/auth';
import { getApiErrorMessage } from 'utils/columns';

import AuthLayout from './AuthLayout';
import { resetPasswordSchema } from './ResetPasswordForm';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  'project manager': 'Project Manager',
  member: 'Member',
};

/** Public page opened from the invitation email: activates the account. */
export function AcceptInvitationForm() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // Read the token once, then remove it from the address bar so it is not
  // kept in browser history or sent in Referer headers
  const [token] = useState(() => searchParams.get('token') ?? '');
  useEffect(() => {
    if (searchParams.has('token')) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);
  const tokenLooksValid = TOKEN_PATTERN.test(token);

  const preview = useQuery({
    queryKey: ['invitation-preview', token],
    queryFn: () => getInvitationPreview(token),
    enabled: tokenLooksValid,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const form = useForm({
    initialValues: { password: '', confirmPassword: '' },
    validate: zodResolver(resetPasswordSchema),
  });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activatedEmail, setActivatedEmail] = useState<string | null>(null);

  const handleSubmit = async ({ password }: { password: string }) => {
    setIsSubmitting(true);
    setError(null);
    try {
      const result = await acceptInvitation(token, password);
      setActivatedEmail(result.email);
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Your account could not be activated.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (activatedEmail) {
    return (
      <AuthLayout title="Account activated">
        <Alert color="teal" icon={<Check size={18} />} mb={24}>
          Your account is ready. Sign in with
          {' '}
          {activatedEmail}
          {' '}
          and the password
          you just chose.
        </Alert>
        <Button
          w="100%"
          size="md"
          onClick={() =>
            navigate('/login', { replace: true, state: { email: activatedEmail } })
          }
        >
          Sign in
        </Button>
      </AuthLayout>
    );
  }

  let content: React.ReactNode;
  if (!tokenLooksValid) {
    content = (
      <Alert color="red" icon={<AlertCircle size={18} />}>
        This invitation link is incomplete or invalid. Open the newest
        invitation email, or ask your admin to send a new one.
      </Alert>
    );
  } else if (preview.isLoading) {
    content = (
      <Stack align="center" py={24}>
        <Loader />
        <Text size="sm" color="dimmed">
          Checking your invitation…
        </Text>
      </Stack>
    );
  } else if (preview.isError) {
    content = (
      <Alert
        color="red"
        icon={<AlertCircle size={18} />}
        title="This invitation can't be used"
      >
        {getApiErrorMessage(
          preview.error,
          'This invitation link is invalid. Ask your admin to send a new one.'
        )}
      </Alert>
    );
  } else if (preview.data) {
    const invite = preview.data;
    content = (
      <>
        <Text mb="md">
          {invite.invitedBy
            ? `${invite.invitedBy} invited you`
            : 'You have been invited'}
          {' '}
          to join
          {' '}
          <b>{invite.organization}</b>
          {' '}
          as
          {' '}
          <b>{ROLE_LABELS[invite.role] ?? invite.role}</b>
          .
        </Text>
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
          <TextInput
            label="Name"
            value={`${invite.firstName} ${invite.lastName}`}
            readOnly
            mb={16}
          />
          <TextInput
            label="Email"
            value={invite.email}
            readOnly
            autoComplete="username"
            mb={16}
          />
          <PasswordInput
            label="Password"
            description="At least 8 characters"
            autoComplete="new-password"
            data-autofocus
            mb={16}
            {...form.getInputProps('password')}
          />
          <PasswordInput
            label="Confirm password"
            autoComplete="new-password"
            mb={12}
            {...form.getInputProps('confirmPassword')}
          />
          <Text size="xs" color="dimmed" mb={24}>
            This link expires on
            {' '}
            {new Date(invite.expiresAt).toLocaleString()}
            {' '}
            and can only be used once.
          </Text>
          <Button type="submit" w="100%" size="md" loading={isSubmitting}>
            Activate account
          </Button>
        </form>
      </>
    );
  }

  return (
    <AuthLayout title="Join your team">
      {content}
      <Text align="center" mt={24} size="sm">
        Already activated?
        {' '}
        <Anchor component={Link} to="/login">
          Sign in
        </Anchor>
      </Text>
    </AuthLayout>
  );
}
