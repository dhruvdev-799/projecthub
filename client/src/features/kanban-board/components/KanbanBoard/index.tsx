import { Button, Center, SegmentedControl, Text } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { DragDropContext, Droppable, DropResult } from 'react-beautiful-dnd';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowsHorizontal,
  ChartPie,
  LayoutKanban,
  List,
  Plus,
} from 'tabler-icons-react';

import { useReorderColumns } from 'api/columns/reorderColumns';
import { useUpdateIssueStatus } from 'api/issues/updateIssueStatus';
import { useGetProject } from 'api/projects/getProject';
import ExportImportMenu from 'components/ExportImportMenu';
import MainHeading from 'components/MainHeading';
import NotFound from 'components/NotFound';
import { useHorizontalOverflow } from 'hooks/useHorizontalOverflow';
import { useUser } from 'hooks/useUser';
import { Issue, Project } from 'types';
import { getAllIssues, moveIssue, moveItem } from 'utils/columns';
import { IssueRow } from 'utils/issueSort';

import AddColumn from '../ColumnManagement/AddColumn';
import CreateIssueModal from '../CreateIssueModal';
import IssueList from '../IssueList';
import IssueModal from '../IssueModal';
import IssuesFilter from '../IssuesFilter';
import KanbanCard from '../KanbanCard';
import PageSkeleton from '../PageSkeleton';
import styles from './KanbanBoard.module.css';

const COLUMN_DND_TYPE = 'COLUMN';

export function KanbanBoard() {
  const { projectId } = useParams();

  const { user } = useUser();

  const { data, isLoading, isError, isSuccess } = useGetProject(
    projectId,
    user._id
  );

  const [project, setProject] = useState<Project>(
    data || {
      _id: '',
      name: '',
      members: [],
      description: '',
      category: 'business',
      columns: [],
    }
  );
  const [isProjectLoaded, setIsProjectLoaded] = useState(false);

  const updateIssueStatusMutation = useUpdateIssueStatus(project?._id || '');
  const reorderColumnsMutation = useReorderColumns(
    project?._id || '',
    user.org?._id
  );

  // Column management is restricted to admins and project managers (also
  // enforced by the server)
  const canManageColumns =
    user.role === 'admin' || user.role === 'project manager';

  const [titleFilter, setTitleFilter] = useState('');
  const [debouncedTitleFilter] = useDebouncedValue(titleFilter, 350);
  const [filteredAssignees, setFilteredAssignees] = useState<string[]>([]);
  const [createIssueOpened, setCreateIssueOpened] = useState(false);

  // Board or list view, kept in the URL so it survives refreshes and links
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get('view') === 'list' ? 'list' : 'board';
  const setView = (nextView: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextView === 'list') next.set('view', 'list');
    else next.delete('view');
    setSearchParams(next);
  };

  const { ref: boardRef, overflow } = useHorizontalOverflow<HTMLDivElement>([
    isProjectLoaded,
    view,
  ]);

  /*
  Anti-pattern in React Query, but required for dnd to work:
  https://github.com/hello-pangea/dnd/issues/424
  */
  useEffect(() => {
    if (isSuccess) {
      setProject(data);
      setIsProjectLoaded(true);
    }
  }, [data, isSuccess]);

  useLayoutEffect(() => {
    setTitleFilter('');
    setFilteredAssignees([]);
  }, [projectId]);

  const filterIssues = (issues: Issue[]) => {
    if (titleFilter.length === 0 && filteredAssignees.length === 0) {
      return issues;
    }

    let filteredIssues = [...issues];

    if (filteredAssignees.length > 0) {
      filteredIssues = filteredIssues.filter((issue) => {
        if (!issue.assignee) {
          return false;
        }
        return filteredAssignees.includes(issue.assignee);
      });
    }

    if (debouncedTitleFilter.length > 0) {
      filteredIssues = filteredIssues.filter((issue) =>
        issue.title
          .toLowerCase()
          .includes(debouncedTitleFilter.toLowerCase().trim())
      );
    }

    return filteredIssues;
  };

  const allIssues = useMemo(() => getAllIssues(project), [project]);

  const openIssue = (issue: IssueRow) => {
    const next = new URLSearchParams(searchParams);
    next.set('selectedIssue', issue._id);
    setSearchParams(next);
  };

  const onDragEnd = (result: DropResult) => {
    const { draggableId, source, destination, type } = result;

    if (!destination) {
      return;
    }

    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    // Whole column dragged: only the column order changes, never issues
    if (type === COLUMN_DND_TYPE) {
      const reorderedColumns = moveItem(
        project.columns,
        source.index,
        destination.index
      );
      setProject((prev) => ({ ...prev, columns: reorderedColumns }));
      reorderColumnsMutation.mutate({
        columnIds: reorderedColumns.map((column) => column._id),
      });
      return;
    }

    // Issue dragged within or between columns (droppableId = column ID).
    // dnd indexes refer to the *filtered* lists, so translate them to
    // positions in the full column arrays.
    const sourceColumn = project.columns.find(
      (column) => column._id === source.droppableId
    );
    const destinationColumn = project.columns.find(
      (column) => column._id === destination.droppableId
    );
    if (!sourceColumn || !destinationColumn) {
      return;
    }

    const sourceIndex = sourceColumn.issues.findIndex(
      (issue) => issue._id === draggableId
    );
    const destinationIssues = destinationColumn.issues.filter(
      (issue) => issue._id !== draggableId
    );
    const visibleDestinationIssues = filterIssues(destinationIssues);
    let destinationIndex: number;
    if (destination.index < visibleDestinationIssues.length) {
      destinationIndex = destinationIssues.indexOf(
        visibleDestinationIssues[destination.index]
      );
    } else if (visibleDestinationIssues.length > 0) {
      destinationIndex =
        destinationIssues.indexOf(
          visibleDestinationIssues[visibleDestinationIssues.length - 1]
        ) + 1;
    } else {
      destinationIndex = destinationIssues.length;
    }

    updateIssueStatusMutation.mutate({
      issueId: draggableId,
      sourceColumnId: sourceColumn._id,
      sourceIndex,
      destinationColumnId: destinationColumn._id,
      destinationIndex,
    });

    setProject((prev) => ({
      ...prev,
      columns: moveIssue(
        prev.columns,
        sourceColumn._id,
        sourceIndex,
        destinationColumn._id,
        destinationIndex
      ),
    }));
  };

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (isError) {
    return <NotFound />;
  }

  if (isSuccess && !isProjectLoaded) {
    return <PageSkeleton />;
  }

  return (
    <>
      <MainHeading
        title={project.name}
        description={
          view === 'board'
            ? 'Drag issues between columns to update their status, or click an issue to view and edit it.'
            : 'All issues in this project. Click a column heading to sort, or a row to open the issue.'
        }
        actions={
          <>
            <SegmentedControl
              value={view}
              onChange={setView}
              aria-label="Choose how issues are displayed"
              data={[
                {
                  value: 'board',
                  label: (
                    <Center style={{ gap: 6 }}>
                      <LayoutKanban size={16} />
                      <span>Board</span>
                    </Center>
                  ),
                },
                {
                  value: 'list',
                  label: (
                    <Center style={{ gap: 6 }}>
                      <List size={16} />
                      <span>List</span>
                    </Center>
                  ),
                },
              ]}
            />
            <ExportImportMenu
              projectId={project._id}
              projectName={project.name}
              canImport={canManageColumns}
            />
            <Button
              component={Link}
              to={`/dashboard/${project._id}`}
              variant="default"
              leftIcon={<ChartPie size={16} />}
            >
              Project dashboard
            </Button>
            <Button
              leftIcon={<Plus size={16} />}
              onClick={() => setCreateIssueOpened(true)}
              disabled={project.columns.length === 0}
            >
              New issue
            </Button>
          </>
        }
      />
      <IssuesFilter
        titleFilter={titleFilter}
        setTitleFilter={setTitleFilter}
        filteredAssignees={filteredAssignees}
        setFilteredAssignees={setFilteredAssignees}
        members={project.members}
      />
      <IssueModal
        members={project.members}
        columns={project.columns}
        orgId={user.org?._id}
        projectId={projectId || ''}
      />
      <CreateIssueModal
        opened={createIssueOpened}
        onClose={() => setCreateIssueOpened(false)}
        project={project}
        userId={user._id}
        orgId={user.org?._id}
        isDemoUser={user.isDemo || false}
      />
      {view === 'list' && (
        <IssueList
          project={project}
          issues={filterIssues(allIssues)}
          totalIssues={allIssues.length}
          onOpenIssue={openIssue}
        />
      )}
      {view === 'board' && (
        <>
          {(overflow.left || overflow.right) && (
            <Text size="xs" color="dimmed" mb={6} className={styles.hint}>
              <ArrowsHorizontal size={14} aria-hidden="true" />
              {`${project.columns.length} columns. Scroll sideways to see them all.`}
            </Text>
          )}
          <DragDropContext onDragEnd={onDragEnd}>
            <div
              className={`${styles.frame} ${
                overflow.left ? styles['fade-left'] : ''
              } ${overflow.right ? styles['fade-right'] : ''}`}
            >
              <div className={styles.board} ref={boardRef}>
                <Droppable
                  droppableId="board"
                  direction="horizontal"
                  type={COLUMN_DND_TYPE}
                >
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={
                        snapshot.isDraggingOver
                          ? `${styles.columns} ${styles.reordering}`
                          : styles.columns
                      }
                    >
                      {project.columns.map((column, index) => (
                        <KanbanCard
                          key={column._id}
                          column={column}
                          index={index}
                          issues={filterIssues(column.issues)}
                          columns={project.columns}
                          canManageColumns={canManageColumns}
                          projectId={projectId}
                          userId={user._id}
                          members={project.members}
                          orgId={user.org?._id}
                          isDemoUser={user.isDemo || false}
                        />
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
                {canManageColumns && projectId && (
                  <AddColumn
                    projectId={projectId}
                    orgId={user.org?._id}
                    columns={project.columns}
                  />
                )}
              </div>
            </div>
          </DragDropContext>
        </>
      )}
    </>
  );
}
