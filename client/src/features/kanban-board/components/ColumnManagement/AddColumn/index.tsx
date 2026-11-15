import { Button, Group, TextInput, UnstyledButton } from '@mantine/core';
import { useForm } from '@mantine/form';
import { getHotkeyHandler } from '@mantine/hooks';
import React, { useState } from 'react';
import { Plus } from 'tabler-icons-react';

import { useCreateColumn } from 'api/columns/createColumn';
import { Column } from 'types';
import {
  COLUMN_NAME_MAX_LENGTH,
  normalizeColumnName,
  validateColumnName,
} from 'utils/columns';

import styles from './AddColumn.module.css';

type AddColumnProps = {
  projectId: string;
  orgId: string | undefined;
  columns: Column[];
};

function AddColumnForm({
  projectId,
  orgId,
  columns,
  onClose,
}: AddColumnProps & { onClose: () => void }) {
  const createColumnMutation = useCreateColumn(orgId);

  const form = useForm({
    initialValues: { name: '' },
    validate: {
      name: (value) => validateColumnName(value, columns),
    },
  });

  const handleSubmit = ({ name }: { name: string }) => {
    createColumnMutation.mutate(
      { projectId, name: normalizeColumnName(name) },
      { onSuccess: onClose }
    );
  };

  return (
    <form onSubmit={form.onSubmit(handleSubmit)} className={styles.form}>
      <TextInput
        placeholder="Column name"
        aria-label="New column name"
        maxLength={COLUMN_NAME_MAX_LENGTH + 10}
        autoFocus
        disabled={createColumnMutation.isLoading}
        onKeyDown={getHotkeyHandler([['Escape', onClose]])}
        {...form.getInputProps('name')}
      />
      <Group position="right" spacing={5} mt={8}>
        <Button
          variant="subtle"
          color="gray"
          compact
          onClick={onClose}
          disabled={createColumnMutation.isLoading}
        >
          Cancel
        </Button>
        <Button type="submit" compact loading={createColumnMutation.isLoading}>
          Add column
        </Button>
      </Group>
    </form>
  );
}

function AddColumn(props: AddColumnProps) {
  const [isAdding, setIsAdding] = useState(false);

  return (
    <div className={styles.container}>
      {isAdding ? (
        <AddColumnForm {...props} onClose={() => setIsAdding(false)} />
      ) : (
        <UnstyledButton
          className={styles.button}
          onClick={() => setIsAdding(true)}
        >
          <Plus size={16} />
          <span>Add column</span>
        </UnstyledButton>
      )}
    </div>
  );
}

export default AddColumn;
