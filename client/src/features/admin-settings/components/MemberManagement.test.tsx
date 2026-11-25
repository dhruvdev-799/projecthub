import { fireEvent, screen, waitFor } from '@testing-library/react';
import React from 'react';

import ManageMembersModal from 'features/project-management/components/ProjectsTable/ActionsBtn/ManageMembersModal';
import { customAxios } from 'lib/axios';
import { renderWithProviders } from 'test-utils/render';
import { Project, User } from 'types';

import AddMemberModal from './AddMemberModal';
import EditRoleModal from './OrgMembersTable/ActionsBtn/EditRoleModal';
import RemoveMemberModal from './OrgMembersTable/ActionsBtn/RemoveMemberModal';

jest.mock('lib/axios', () => ({
  customAxios: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedAxios = customAxios as unknown as Record<
  'get' | 'post' | 'patch' | 'put' | 'delete',
  jest.Mock
>;

const person = (
  id: string,
  firstName: string,
  role: User['role']
): User<string> => ({
  _id: id,
  firstName,
  lastName: 'Lee',
  email: `${firstName.toLowerCase()}@example.com`,
  role,
  position: 'Engineer',
  org: 'o1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  completedWelcome: true,
});

const axiosError = (message: string) => ({
  isAxiosError: true,
  response: { status: 400, data: { message } },
});

afterEach(() => jest.clearAllMocks());

describe('AddMemberModal', () => {
  it('validates input before calling the API', async () => {
    renderWithProviders(
      <AddMemberModal opened onClose={jest.fn()} orgId="o1" />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add account' }));
    expect(
      await screen.findByText('Enter a valid email address')
    ).toBeInTheDocument();
    expect(screen.getByText('Enter a position')).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('adds an existing account and closes', async () => {
    const onClose = jest.fn();
    mockedAxios.post.mockResolvedValue({
      data: { status: 'added', user: person('u9', 'Nia', 'member') },
    });
    renderWithProviders(<AddMemberModal opened onClose={onClose} orgId="o1" />);
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'nia@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Position/), {
      target: { value: 'Designer' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add account' }));
    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        '/organizations/o1/members',
        {
          email: 'nia@example.com',
          role: 'member',
          position: 'Designer',
        }
      )
    );
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('shows the server reason when a member cannot be added', async () => {
    mockedAxios.post.mockRejectedValue(
      axiosError('This person already belongs to another organization')
    );
    renderWithProviders(
      <AddMemberModal opened onClose={jest.fn()} orgId="o1" />
    );
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'taken@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Position/), {
      target: { value: 'QA' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add account' }));
    expect(
      await screen.findByText(
        'This person already belongs to another organization'
      )
    ).toBeInTheDocument();
  });
});

describe('EditRoleModal', () => {
  it('updates role and position, and explains refusals', async () => {
    mockedAxios.patch.mockRejectedValue(
      axiosError(
        'An organization needs at least one admin. Make someone else an admin first.'
      )
    );
    renderWithProviders(
      <EditRoleModal
        opened
        onClose={jest.fn()}
        member={person('u1', 'Ana', 'admin')}
        orgId="o1"
      />
    );
    fireEvent.change(screen.getByLabelText('Position'), {
      target: { value: 'Lead' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() =>
      expect(mockedAxios.patch).toHaveBeenCalledWith(
        '/organizations/o1/members/u1',
        {
          role: 'admin',
          position: 'Lead',
        }
      )
    );
    expect(await screen.findByText(/at least one admin/)).toBeInTheDocument();
  });
});

describe('RemoveMemberModal', () => {
  it('explains the consequences and removes only after confirmation', async () => {
    const onClose = jest.fn();
    mockedAxios.delete.mockResolvedValue({
      data: { removedUserId: 'u2', projectsUpdated: 1, issuesUnassigned: 2 },
    });
    renderWithProviders(
      <RemoveMemberModal
        opened
        onClose={onClose}
        member={person('u2', 'Ben', 'member')}
        orgId="o1"
      />
    );
    expect(screen.getByText('Remove Ben Lee?')).toBeInTheDocument();
    expect(
      screen.getByText(/Issues assigned to them become unassigned/)
    ).toBeInTheDocument();
    expect(mockedAxios.delete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove member' }));
    await waitFor(() =>
      expect(mockedAxios.delete).toHaveBeenCalledWith(
        '/organizations/o1/members/u2'
      )
    );
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});

describe('ManageMembersModal', () => {
  const project = {
    _id: 'p1',
    name: 'Website',
    members: [person('u1', 'Ana', 'admin'), person('u2', 'Ben', 'member')],
    description: '',
    category: 'software',
    columns: [],
  } as unknown as Project;

  it('saves the selected organization members', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        _id: 'o1',
        members: [
          person('u1', 'Ana', 'admin'),
          person('u2', 'Ben', 'member'),
          person('u3', 'Cy', 'member'),
        ],
      },
    });
    mockedAxios.put.mockResolvedValue({
      data: { project, issuesUnassigned: 0 },
    });
    const onClose = jest.fn();
    renderWithProviders(
      <ManageMembersModal
        opened
        onClose={onClose}
        project={project}
        orgId="o1"
      />
    );
    expect(await screen.findByText('Ana Lee (admin)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save members' }));
    await waitFor(() =>
      expect(mockedAxios.put).toHaveBeenCalledWith('/projects/p1/members', {
        members: ['u1', 'u2'],
      })
    );
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
