import { Button, SimpleGrid } from '@mantine/core';
import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { LayoutKanban } from 'tabler-icons-react';

import { useGetProject } from 'api/projects/getProject';
import Card from 'components/Card/Card';
import DashboardTabs from 'components/DashboardTabs';
import MainHeading from 'components/MainHeading';
import NotFound from 'components/NotFound';
import ProjectCard from 'components/ProjectCard';
import { useUser } from 'hooks/useUser';

import AssignedTable from './AssignedTable';
import IssueStatusDoughnut from './IssueStatusDoughnut';
import IssueTypesPieChart from './IssueTypesPieChart';
import PageSkeleton from './PageSkeleton';
import ProjectHistory from './ProjectHistory';

export function ProjectDashboard() {
  const { projectId } = useParams();

  const { user } = useUser();

  const {
    data: project,
    isLoading,
    isError,
    isSuccess,
  } = useGetProject(projectId, user._id);

  if (isError) {
    return <NotFound />;
  }

  return (
    <>
      <MainHeading
        title="Dashboard"
        description={
          project
            ? `Charts, your assigned issues and recent activity for ${project.name}. Open the board to create and move issues.`
            : 'Charts, assigned issues and recent activity for this project.'
        }
        actions={
          project && (
            <Button
              component={Link}
              to={`/projects/${project._id}`}
              leftIcon={<LayoutKanban size={16} />}
            >
              Open board
            </Button>
          )
        }
      />
      <DashboardTabs />
      {isLoading && <PageSkeleton />}
      {isSuccess && (
        <>
          <SimpleGrid
            breakpoints={[{ minWidth: 1024, cols: 2 }]}
            mb="lg"
            spacing="lg"
          >
            <ProjectCard large project={project} />
            <Card title="Issue Status">
              <IssueStatusDoughnut project={project} />
            </Card>
            <Card title="Issue Types">
              <IssueTypesPieChart project={project} />
            </Card>
            <Card title="Assigned to Me">
              <AssignedTable project={project} />
            </Card>
          </SimpleGrid>
          <Card title="Recent Activity">
            <ProjectHistory projectId={projectId} />
          </Card>
        </>
      )}
    </>
  );
}
