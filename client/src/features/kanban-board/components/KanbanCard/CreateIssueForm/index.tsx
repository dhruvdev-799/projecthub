import { Button, Group, Textarea } from '@mantine/core';
import { DatePicker } from '@mantine/dates';
import { useForm } from '@mantine/form';
import { useClickOutside, useHotkeys, getHotkeyHandler } from '@mantine/hooks';
import React, { useRef } from 'react';
import { Calendar } from 'tabler-icons-react';

import { useCreateIssue } from 'api/issues/createIssue';
import { Issue } from 'types';

import styles from './CreateIssueForm.module.css';
import PriorityOptions from './PriorityOptions';
import TypeOptions from './TypeOptions';
import { CreateIssueFormValues } from './types';

type CreateIssueFormProps = {
  onCloseCreateIssueForm: () => void;
  status: Issue['status'];
  columnId: string;
  projectId: string | undefined;
  userId: string;
  orgId: string | undefined;
  isDemoUser: boolean;
};

function CreateIssueForm({
  onCloseCreateIssueForm,
  status,
  columnId,
  projectId,
  userId,
  orgId,
  isDemoUser,
}: CreateIssueFormProps) {
  // The date picker's dropdown renders in a portal, so clicks inside it must
  // not count as "outside" clicks that close the form
  const isDatePickerOpen = useRef(false);
  const ref = useClickOutside(() => {
    if (!isDatePickerOpen.current) onCloseCreateIssueForm();
  });
  useHotkeys([
    [
      'Escape',
      () => {
        if (!isDatePickerOpen.current) onCloseCreateIssueForm();
      },
    ],
  ]);

  const form = useForm<CreateIssueFormValues>({
    initialValues: {
      title: '',
      type: 'task',
      priority: 'high',
      dueDate: null,
    },
    validate: {
      title: (value) =>
        value.trim().length === 0 ? '*Title cannot be empty' : null,
    },
  });

  const createIssueMutation = useCreateIssue(orgId, () => {
    onCloseCreateIssueForm();
  });

  const handleSubmit = (values: CreateIssueFormValues) => {
    const { dueDate, ...rest } = values;
    createIssueMutation.mutate({
      ...rest,
      title: rest.title.trim(),
      dueDate: dueDate || undefined,
      status,
      columnId,
      project: projectId,
      reporter: userId,
      isDemo: isDemoUser,
    });
  };

  return (
    <div ref={ref} className={styles.container}>
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Textarea
          placeholder="What needs to be done?"
          variant="unstyled"
          minRows={2}
          maxRows={2}
          {...form.getInputProps('title')}
          styles={(theme) => ({
            invalid: {
              '&::placeholder': {
                color: theme.colors.gray[5],
              },
            },
            error: {
              marginBottom: 10,
            },
          })}
          autoFocus
          aria-label="Textarea for issue title"
          onKeyDown={getHotkeyHandler([
            [
              'Escape',
              () => {
                onCloseCreateIssueForm();
              },
            ],
          ])}
        />
        <DatePicker
          size="xs"
          placeholder="Due date (optional)"
          aria-label="Due date (optional)"
          inputFormat="D MMM YYYY"
          clearable
          icon={<Calendar size={14} />}
          withinPortal
          onDropdownOpen={() => {
            isDatePickerOpen.current = true;
          }}
          onDropdownClose={() => {
            // Let the closing click/keypress finish before re-enabling
            setTimeout(() => {
              isDatePickerOpen.current = false;
            }, 0);
          }}
          mb={6}
          {...form.getInputProps('dueDate')}
        />
        <Group noWrap spacing={5} className={styles.group}>
          <TypeOptions form={form} />
          <PriorityOptions form={form} />
          {!createIssueMutation.isLoading && !createIssueMutation.isSuccess && (
            <Button
              type="button"
              variant="subtle"
              px={6}
              ml="auto"
              color="gray"
              styles={{
                root: {
                  height: 28,
                },
              }}
              onClick={onCloseCreateIssueForm}
            >
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            variant="subtle"
            px={6}
            ml={
              !createIssueMutation.isLoading && !createIssueMutation.isSuccess
                ? 0
                : 'auto'
            }
            loading={
              createIssueMutation.isLoading || createIssueMutation.isSuccess
            }
            styles={{
              root: {
                height: 28,
              },
            }}
          >
            Create
          </Button>
        </Group>
      </form>
    </div>
  );
}

export default CreateIssueForm;
