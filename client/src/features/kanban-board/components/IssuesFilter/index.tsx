import {
  Avatar,
  Button,
  Divider,
  Group,
  MediaQuery,
  Text,
  Tooltip,
} from '@mantine/core';
import React from 'react';

import TableSearch from 'components/TableSearch';
import { User } from 'types';
import { getInitials } from 'utils/getInitials';

import styles from './IssuesFilter.module.css';

type IssuesFilterProps = {
  titleFilter: string;
  setTitleFilter: React.Dispatch<React.SetStateAction<string>>;
  filteredAssignees: string[];
  setFilteredAssignees: React.Dispatch<React.SetStateAction<string[]>>;
  members: User<string>[];
};

function IssuesFilter({
  titleFilter,
  setTitleFilter,
  filteredAssignees,
  setFilteredAssignees,
  members,
}: IssuesFilterProps) {
  const handleAvatarClick = (assigneeId: string) => {
    setFilteredAssignees((prevAssignees) => {
      const isActive = prevAssignees.some(
        (assignee) => assignee === assigneeId
      );

      if (isActive) {
        return prevAssignees.filter((assignee) => assignee !== assigneeId);
      }
      return [...prevAssignees, assigneeId];
    });
  };

  const hasFilters = titleFilter.length > 0 || filteredAssignees.length > 0;

  return (
    <Group
      mt={14}
      mb={16}
      spacing="md"
      role="search"
      aria-label="Filter issues"
    >
      <MediaQuery smallerThan={426} styles={{ width: '100%' }}>
        <TableSearch
          placeholder="Filter issues by title"
          label="Filter issues by title"
          value={titleFilter}
          onChange={setTitleFilter}
          w={300}
        />
      </MediaQuery>
      <Group spacing={8}>
        <Text size="sm" color="dimmed" weight={600}>
          Assignee:
        </Text>
        <Avatar.Group spacing={5}>
          {members.map((member) => {
            const isActive = filteredAssignees.includes(member._id);
            const name = `${member.firstName} ${member.lastName}`;
            return (
              <Tooltip
                key={member._id}
                label={
                  isActive
                    ? `Showing ${name}'s issues`
                    : `Show ${name}'s issues`
                }
                withArrow
                position="bottom"
                openDelay={300}
              >
                <Avatar
                  component="button"
                  type="button"
                  size="md"
                  radius="xl"
                  color="violet.7"
                  aria-pressed={isActive}
                  aria-label={`Filter by assignee ${name}`}
                  className={
                    isActive
                      ? `${styles.avatar} ${styles.active}`
                      : styles.avatar
                  }
                  onClick={() => handleAvatarClick(member._id)}
                >
                  {getInitials(member.firstName, member.lastName)}
                </Avatar>
              </Tooltip>
            );
          })}
        </Avatar.Group>
        <MediaQuery smallerThan={320} styles={{ display: 'none' }}>
          <Divider orientation="vertical" ml={6} />
        </MediaQuery>
        <Button
          variant="subtle"
          color="dark.3"
          disabled={!hasFilters}
          onClick={() => {
            setTitleFilter('');
            setFilteredAssignees([]);
          }}
          styles={(theme) => ({
            root: {
              paddingLeft: 5,
              paddingRight: 5,
              fontSize: 15,
              '&:hover': {
                backgroundColor: theme.colors.gray[2],
              },
              '&:disabled': {
                backgroundColor: 'transparent',
              },
            },
          })}
        >
          Clear filters
        </Button>
      </Group>
    </Group>
  );
}

export default IssuesFilter;
