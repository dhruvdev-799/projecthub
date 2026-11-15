import { Button, Group, Select } from '@mantine/core';
import React, { useMemo, useState } from 'react';
import { FolderOff, Plus, Search } from 'tabler-icons-react';

import { useGetProjects } from 'api/projects/getProjects';
import EmptyState from 'components/EmptyState';
import MainHeading from 'components/MainHeading';
import NotFound from 'components/NotFound';
import TableSearch from 'components/TableSearch';
import { useUser } from 'hooks/useUser';
import { Project } from 'types';

import CreateProjectModal from '../CreateProjectModal';
import PageSkeleton from '../PageSkeleton';
import ProjectsTable from '../ProjectsTable';
import styles from './ProjectManagement.module.css';

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All categories' },
  { value: 'business', label: 'Business' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'software', label: 'Software' },
];

export function ProjectManagement() {
  const { user } = useUser();
  const { data, isLoading, isError } = useGetProjects(user.org?._id, user._id);

  const [opened, setOpened] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');

  const filteredProjects = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.projects ?? []).filter(
      (project: Project) =>
        (category === 'all' || project.category === category) &&
        (query === '' ||
          project.name.toLowerCase().includes(query) ||
          project.description.toLowerCase().includes(query))
    );
  }, [data?.projects, search, category]);

  if (user.role === 'member') {
    return <NotFound />;
  }

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (isError) {
    return <NotFound />;
  }

  const createButton = (
    <Button leftIcon={<Plus size={16} />} onClick={() => setOpened(true)}>
      Create Project
    </Button>
  );

  return (
    <>
      <MainHeading
        title="Project Management"
        description="Create, edit and delete your organization's projects. Open a project's name to go to its board."
        actions={createButton}
      />
      <h2 className={styles.title}>All Projects</h2>
      {data.projects.length > 0 && (
        <>
          <Group spacing="md" mb="sm">
            <TableSearch
              label="Search projects by name or description"
              placeholder="Search projects"
              value={search}
              onChange={setSearch}
              w={280}
            />
            <Select
              aria-label="Filter projects by category"
              data={CATEGORY_OPTIONS}
              value={category}
              onChange={(value) => setCategory(value ?? 'all')}
              w={180}
            />
          </Group>
          {filteredProjects.length > 0 ? (
            <ProjectsTable projects={filteredProjects} orgId={user.org?._id} />
          ) : (
            <EmptyState
              icon={<Search size={28} />}
              title="No projects match your search"
              description="Try a different name or choose “All categories”."
            />
          )}
        </>
      )}
      {data.projects.length === 0 && (
        <EmptyState
          icon={<FolderOff size={32} />}
          title="No projects yet"
          description="Projects hold a board of issues for your team. Create one to get started."
          action={createButton}
        />
      )}
      <CreateProjectModal
        opened={opened}
        onClose={() => setOpened(false)}
        user={user}
      />
    </>
  );
}
