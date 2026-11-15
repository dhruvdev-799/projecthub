import { Select } from '@mantine/core';
import { UseFormReturnType } from '@mantine/form';
import React from 'react';

import { Column } from 'types';
import { toIssueStatus } from 'utils/columns';

import { FormValues } from './types';

type StatusOptionsProps = {
  form: UseFormReturnType<FormValues>;
  columns: Column[];
};

function StatusOptions({ form, columns }: StatusOptionsProps) {
  // Options follow the board's current columns and order
  const data = columns.map((column) => ({
    value: toIssueStatus(column.name),
    label: column.name.toUpperCase(),
  }));

  return (
    <Select
      label="Status"
      withAsterisk
      title="The board column this issue is in"
      data={data}
      {...form.getInputProps('status')}
    />
  );
}

export default StatusOptions;
