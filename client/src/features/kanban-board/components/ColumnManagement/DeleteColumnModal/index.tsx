import { ActionIcon, Button, Group, Modal, Select, Text } from '@mantine/core';
import React, { useState } from 'react';
import { AlertTriangle, X } from 'tabler-icons-react';

import { useDeleteColumn } from 'api/columns/deleteColumn';
import { Column } from 'types';

import styles from './DeleteColumnModal.module.css';

type DeleteColumnModalProps = {
  opened: boolean;
  onClose: () => void;
  column: Column;
  columns: Column[];
  projectId: string;
  orgId: string | undefined;
};

function DeleteColumnContent({
  onClose,
  column,
  columns,
  projectId,
  orgId,
}: Omit<DeleteColumnModalProps, 'opened'>) {
  const deleteColumnMutation = useDeleteColumn(orgId);
  const otherColumns = columns.filter((col) => col._id !== column._id);
  const issueCount = column.issues.length;
  const [moveTo, setMoveTo] = useState<string | null>(
    otherColumns[0]?._id ?? null
  );

  const handleDelete = () => {
    deleteColumnMutation.mutate(
      {
        projectId,
        columnId: column._id,
        columnName: column.name,
        moveTo: issueCount > 0 && moveTo ? moveTo : undefined,
      },
      { onSuccess: onClose }
    );
  };

  return (
    <>
      <div className={styles.header}>
        <AlertTriangle color="#DE350B" size={24} />
        <Text weight={700} size={20}>
          Delete column?
        </Text>
        <ActionIcon
          ml="auto"
          color="dark"
          className={styles['action-btn']}
          onClick={onClose}
          aria-label="Close delete column modal"
        >
          <X size={20} />
        </ActionIcon>
      </div>
      {issueCount === 0 ? (
        <Text size={15}>
          {`Are you sure you want to delete the "${column.name}" column? It contains no issues.`}
        </Text>
      ) : (
        <>
          <Text size={15} mb={15}>
            {`The "${column.name}" column contains ${issueCount} ${
              issueCount === 1 ? 'issue' : 'issues'
            }. Issues are never deleted. Choose the column they will be moved to.`}
          </Text>
          <Select
            label={`Move ${issueCount === 1 ? 'issue' : 'issues'} to`}
            withAsterisk
            data={otherColumns.map((col) => ({
              value: col._id,
              label: col.name,
            }))}
            value={moveTo}
            onChange={setMoveTo}
          />
        </>
      )}
      <Group mt={25} position="right">
        <Button
          variant="default"
          onClick={onClose}
          disabled={deleteColumnMutation.isLoading}
        >
          Cancel
        </Button>
        <Button
          color="red.8"
          onClick={handleDelete}
          disabled={issueCount > 0 && !moveTo}
          loading={deleteColumnMutation.isLoading}
        >
          Delete column
        </Button>
      </Group>
    </>
  );
}

function DeleteColumnModal({ opened, onClose, ...rest }: DeleteColumnModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      overlayOpacity={0.5}
      shadow="xs"
      withCloseButton={false}
      centered
    >
      <DeleteColumnContent onClose={onClose} {...rest} />
    </Modal>
  );
}

export default DeleteColumnModal;
