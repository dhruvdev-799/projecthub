import { useDebouncedValue } from '@mantine/hooks';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { DragDropContext, Droppable, DropResult } from 'react-beautiful-dnd';
import { useParams } from 'react-router-dom';

import { useReorderColumns } from 'api/columns/reorderColumns';
import { useUpdateIssueStatus } from 'api/issues/updateIssueStatus';
import { useGetProject } from 'api/projects/getProject';
import MainHeading from 'components/MainHeading';
import NotFound from 'components/NotFound';
import { useUser } from 'hooks/useUser';
import { Issue, Project } from 'types';
import { moveIssue, moveItem } from 'utils/columns';

import AddColumn from '../ColumnManagement/AddColumn';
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
      <MainHeading title={project.name} />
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
      <DragDropContext onDragEnd={onDragEnd}>
        <div className={styles.board}>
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
      </DragDropContext>
    </>
  );
}
