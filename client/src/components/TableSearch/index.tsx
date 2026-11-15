import { CloseButton, TextInput, TextInputProps } from '@mantine/core';
import React from 'react';
import { Search } from 'tabler-icons-react';

type TableSearchProps = Omit<TextInputProps, 'onChange' | 'value'> & {
  value: string;
  onChange: (value: string) => void;
  label: string;
};

/** Search box used above tables, with a clear button. */
function TableSearch({ value, onChange, label, ...rest }: TableSearchProps) {
  return (
    <TextInput
      aria-label={label}
      icon={<Search size={16} color="#495057" />}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rightSection={
        value ? (
          <CloseButton
            aria-label="Clear search"
            size="sm"
            onClick={() => onChange('')}
          />
        ) : null
      }
      {...rest}
    />
  );
}

export default TableSearch;
