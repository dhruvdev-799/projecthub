import { Button, Group, Modal, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import React from 'react';

import { useRenameColumn } from 'api/columns/renameColumn';
import ModalHeader from 'components/ModalHeader';
import { Column } from 'types';
import {
  COLUMN_NAME_MAX_LENGTH,
  normalizeColumnName,
  validateColumnName,
} from 'utils/columns';

type RenameColumnModalProps = {
  opened: boolean;
  onClose: () => void;
  column: Column;
  columns: Column[];
  projectId: string;
  orgId: string | undefined;
};

function RenameColumnForm({
  onClose,
  column,
  columns,
  projectId,
  orgId,
}: Omit<RenameColumnModalProps, 'opened'>) {
  const renameColumnMutation = useRenameColumn(orgId);

  const form = useForm({
    initialValues: { name: column.name },
    validate: {
      name: (value) => validateColumnName(value, columns, column._id),
    },
  });

  const handleSubmit = ({ name }: { name: string }) => {
    renameColumnMutation.mutate(
      { projectId, columnId: column._id, name: normalizeColumnName(name) },
      { onSuccess: onClose }
    );
  };

  const isUnchanged = normalizeColumnName(form.values.name) === column.name;

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <TextInput
        label="Column name"
        withAsterisk
        data-autofocus
        maxLength={COLUMN_NAME_MAX_LENGTH + 10}
        {...form.getInputProps('name')}
      />
      <Group position="right" spacing={20} mt={20}>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isUnchanged}
          loading={renameColumnMutation.isLoading}
        >
          Rename
        </Button>
      </Group>
    </form>
  );
}

function RenameColumnModal({ opened, onClose, ...rest }: RenameColumnModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      overlayOpacity={0.5}
      shadow="xs"
      withCloseButton={false}
      transitionDuration={300}
      centered
    >
      <ModalHeader
        title="Rename Column"
        onClose={onClose}
        ariaLabel="Close rename column modal"
      />
      <RenameColumnForm onClose={onClose} {...rest} />
    </Modal>
  );
}

export default RenameColumnModal;
