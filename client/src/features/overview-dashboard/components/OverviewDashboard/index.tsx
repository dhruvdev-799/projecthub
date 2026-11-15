import { Button, SimpleGrid } from '@mantine/core';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FolderOff, Settings } from 'tabler-icons-react';

import { useGetProjects } from 'api/projects/getProjects';
import Card from 'components/Card/Card';
import CardHeader from 'components/Card/CardHeader';
import DashboardTabs from 'components/DashboardTabs';
import EmptyState from 'components/EmptyState';
import MainHeading from 'components/MainHeading';
import NotFound from 'components/NotFound';
import ProjectCard from 'components/ProjectCard';
import { useUser } from 'hooks/useUser';
import { getProjectStats } from 'utils/projectStats';

import IssuesChart from '../IssuesChart';
import IssuesProgress from '../IssuesProgress';
import MembersTable from '../MembersTable';
import MyIssues from '../MyIssues';
import PageSkeleton from '../PageSkeleton';
import SummaryStats from '../SummaryStats';
import styles from './OverviewDashboard.module.css';

export function OverviewDashboard() {
  const { user } = useUser();
  const {
    data = {
      projects: [],
      createdIssuesLast7Days: [],
      completedIssuesLast7Days: [],
    },
    isLoading,
    isError,
    isSuccess,
  } = useGetProjects(user.org?._id, user._id);

  const canManageProjects =
    user.role === 'admin' || user.role === 'project manager';

  const stats = useMemo(
    () => getProjectStats(data.projects, user._id),
    [data.projects, user._id]
  );

  if (isError) {
    return <NotFound />;
  }

  return (
    <>
      <MainHeading
        title="Dashboard"
        description="Progress across all your projects. Pick a project tab for its own charts, assigned issues and activity, or open a project to work on its board."
        actions={
          canManageProjects && (
            <Button
              component={Link}
              to="/project-management"
              variant="default"
              leftIcon={<Settings size={16} />}
            >
              Manage projects
            </Button>
          )
        }
      />
      <DashboardTabs />
      {isLoading && <PageSkeleton />}
      {isSuccess && (
        <div className={styles.container}>
          <section aria-label="Summary">
            <SummaryStats stats={stats} />
          </section>
          <div>
            <CardHeader>Your Open Issues</CardHeader>
            <Card>
              <MyIssues projects={data.projects} userId={user._id} />
            </Card>
          </div>
          <div>
            <CardHeader>Statistics</CardHeader>
            <div className={styles.statistics}>
              <Card>
                <IssuesChart
                  createdIssues={data.createdIssuesLast7Days}
                  completedIssues={data.completedIssuesLast7Days}
                />
              </Card>
              <Card title="Overall Progress">
                <IssuesProgress projects={data.projects} />
              </Card>
            </div>
          </div>
          <div>
            <CardHeader>Your Projects</CardHeader>
            {data.projects.length === 0 && (
              <Card>
                <EmptyState
                  icon={<FolderOff size={32} />}
                  title="You are not part of any project yet"
                  description={
                    canManageProjects
                      ? 'Create a project to get a board where your team can track issues.'
                      : 'Ask an admin or project manager to add you to a project.'
                  }
                  action={
                    canManageProjects && (
                      <Button component={Link} to="/project-management">
                        Create a project
                      </Button>
                    )
                  }
                />
              </Card>
            )}
            {data.projects.length > 0 && (
              <SimpleGrid
                spacing="lg"
                breakpoints={[
                  { minWidth: 'xs', cols: 2 },
                  { minWidth: 'sm', cols: 1 },
                  { minWidth: 850, cols: 2 },
                  { minWidth: 'lg', cols: 3 },
                  { minWidth: 1600, cols: 4 },
                  { minWidth: 2000, cols: 5 },
                  { minWidth: 2560, cols: 6 },
                ]}
              >
                {data.projects.map((project) => (
                  <div key={project._id}>
                    <ProjectCard project={project} />
                  </div>
                ))}
              </SimpleGrid>
            )}
          </div>
          <div>
            <CardHeader>Organization Members</CardHeader>
            <MembersTable orgId={user.org?._id} />
          </div>
        </div>
      )}
    </>
  );
}
