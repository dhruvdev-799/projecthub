import { Button, Group, Modal, SimpleGrid } from '@mantine/core';
import { useForm } from '@mantine/form';
import React from 'react';

import { useCreateIssue } from 'api/issues/createIssue';
import ModalHeader from 'components/ModalHeader';
import { Project } from 'types';
import { toIssueStatus } from 'utils/columns';

import AssigneeOptions from '../IssueModal/IssueModalContent/IssueForm/AssigneeOptions';
import DescriptionInput from '../IssueModal/IssueModalContent/IssueForm/DescriptionInput';
import DueDateInput from '../IssueModal/IssueModalContent/IssueForm/DueDateInput';
import PriorityOptions from '../IssueModal/IssueModalContent/IssueForm/PriorityOptions';
import StatusOptions from '../IssueModal/IssueModalContent/IssueForm/StatusOptions';
import TitleInput from '../IssueModal/IssueModalContent/IssueForm/TitleInput';
import TypeOptions from '../IssueModal/IssueModalContent/IssueForm/TypeOptions';
import { FormValues } from '../IssueModal/IssueModalContent/IssueForm/types';

type CreateIssueModalProps = {
  opened: boolean;
  onClose: () => void;
  project: Project;
  userId: string;
  orgId: string | undefined;
  isDemoUser: boolean;
};

function CreateIssueForm({
  onClose,
  project,
  userId,
  orgId,
  isDemoUser,
}: Omit<CreateIssueModalProps, 'opened'>) {
  const createIssueMutation = useCreateIssue(orgId, onClose);

  const form = useForm<FormValues>({
    initialValues: {
      title: '',
      description: '',
      type: 'task',
      // New issues start in the first board column by default
      status: project.columns[0] ? toIssueStatus(project.columns[0].name) : '',
      priority: 'medium',
      assignee: null,
      reporter: userId,
      dueDate: null,
    },
    validate: {
      title: (value) =>
        value.trim().length === 0 ? 'Title cannot be empty' : null,
      description: (value) =>
        value && !value.trim()
          ? 'Description cannot contain only blank spaces'
          : null,
      status: (value) => (value ? null : 'Choose a column'),
    },
  });

  const handleSubmit = (values: FormValues) => {
    const column = project.columns.find(
      (col) => toIssueStatus(col.name) === values.status
    );
    createIssueMutation.mutate({
      project: project._id,
      title: values.title.trim(),
      description: values.description.trim() || undefined,
      type: values.type,
      priority: values.priority,
      status: values.status,
      columnId: column?._id,
      reporter: userId,
      assignee: values.assignee || undefined,
      dueDate: values.dueDate || undefined,
      isDemo: isDemoUser,
    });
  };

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <TitleInput form={form} />
      <DescriptionInput form={form} />
      <SimpleGrid
        cols={3}
        spacing="md"
        breakpoints={[{ maxWidth: 600, cols: 1 }]}
      >
        <TypeOptions form={form} />
        <StatusOptions form={form} columns={project.columns} />
        <PriorityOptions form={form} />
      </SimpleGrid>
      <SimpleGrid
        cols={2}
        spacing="md"
        mt="sm"
        breakpoints={[{ maxWidth: 600, cols: 1 }]}
      >
        <AssigneeOptions form={form} members={project.members} />
        <DueDateInput form={form} />
      </SimpleGrid>
      <Group position="right" spacing={20} mt={10}>
        <Button
          variant="outline"
          onClick={onClose}
          disabled={createIssueMutation.isLoading}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          loading={
            createIssueMutation.isLoading || createIssueMutation.isSuccess
          }
        >
          Create issue
        </Button>
      </Group>
    </form>
  );
}

/** Full issue creation form, including assignee, column and due date. */
function CreateIssueModal({ opened, onClose, ...rest }: CreateIssueModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      overlayOpacity={0.5}
      shadow="xs"
      withCloseButton={false}
      transitionDuration={300}
      size={720}
      centered
    >
      <ModalHeader
        title="New Issue"
        onClose={onClose}
        ariaLabel="Close new issue dialog"
      />
      <CreateIssueForm onClose={onClose} {...rest} />
    </Modal>
  );
}

export default CreateIssueModal;
