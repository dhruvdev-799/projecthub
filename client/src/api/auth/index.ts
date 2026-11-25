import { useMutation, useQueryClient } from '@tanstack/react-query';

import { customAxios } from 'lib/axios';
import { User } from 'types';
import storage from 'utils/storage';

type UserResponse = {
  token: string;
  user: User;
};

type LoginData = {
  email: string;
  password: string;
};

type RegisterData = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
};

const login = async (loginData: LoginData): Promise<UserResponse> => {
  const { data } = await customAxios.post<UserResponse>(
    '/users/login',
    loginData
  );
  return data;
};

const register = async (registerData: RegisterData): Promise<UserResponse> => {
  const { data } = await customAxios.post<UserResponse>(
    '/users/register',
    registerData
  );
  return data;
};

const loginAsGuest = async (): Promise<UserResponse> => {
  const { data } = await customAxios.post<UserResponse>('/users/demo', {
    mode: 'demo',
  });
  return data;
};

export const useAuth = () => {
  const queryClient = useQueryClient();

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: (data) => {
      const { token, user } = data;
      storage.setToken(token);
      queryClient.setQueryData(['auth-user'], user);
    },
  });

  const registerMutation = useMutation({
    mutationFn: register,
    onSuccess: (data) => {
      const { token, user } = data;
      storage.setToken(token);
      queryClient.setQueryData(['auth-user'], user);
    },
  });

  const logout = () => {
    storage.clearToken();
    queryClient.clear();
  };

  const loginAsGuestMutation = useMutation({
    mutationFn: loginAsGuest,
    onSuccess: (data) => {
      const { token, user } = data;
      storage.setToken(token);
      queryClient.setQueryData(['auth-user'], user);
    },
  });

  return {
    login: loginMutation.mutate,
    isLoggingIn: loginMutation.isLoading,
    register: registerMutation.mutate,
    isRegistering: registerMutation.isLoading,
    logout,
    loginAsGuest: loginAsGuestMutation.mutate,
    isLoggingInAsGuest: loginAsGuestMutation.isLoading,
  };
};

export const requestPasswordReset = async (email: string) => {
  const { data } = await customAxios.post<{ message: string }>(
    '/users/password-reset/request',
    { email }
  );
  return data;
};

export const confirmPasswordReset = async (token: string, password: string) => {
  const { data } = await customAxios.post<{ message: string }>(
    '/users/password-reset/confirm',
    { token, password }
  );
  return data;
};

export type InvitationPreview = {
  organization: string;
  invitedBy: string | null;
  firstName: string;
  lastName: string;
  email: string;
  role: NonNullable<User['role']>;
  expiresAt: string;
};

/** Public: details of an invitation, shown before the account is activated. */
export const getInvitationPreview = async (token: string) => {
  const { data } = await customAxios.get<InvitationPreview>(
    `/invitations/${token}`
  );
  return data;
};

/** Public: activates the invited account with the chosen password. */
export const acceptInvitation = async (token: string, password: string) => {
  const { data } = await customAxios.post<{ message: string; email: string }>(
    `/invitations/${token}/accept`,
    { password }
  );
  return data;
};
