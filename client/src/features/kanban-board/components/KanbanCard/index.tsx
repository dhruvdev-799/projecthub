import { Card, Tooltip } from '@mantine/core';
import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Draggable, Droppable } from 'react-beautiful-dnd';
import { useSearchParams } from 'react-router-dom';
import { CircleCheck, GripVertical } from 'tabler-icons-react';

import { Column, Issue, User } from 'types';
import { toIssueStatus } from 'utils/columns';

import ColumnMenu from '../ColumnManagement/ColumnMenu';
import CreateIssueBtn from './CreateIssueBtn';
import CreateIssueForm from './CreateIssueForm';
import IssueCard from './IssueCard';
import styles from './KanbanCard.module.css';

export const ISSUE_DND_TYPE = 'ISSUE';

type KanbanCardProps = {
  column: Column;
  index: number;
  // Issues to display (after filters); column.issues holds all of them
  issues: Issue[];
  columns: Column[];
  canManageColumns: boolean;
  projectId: string | undefined;
  userId: string;
  members: User<string>[];
  orgId: string | undefined;
  isDemoUser: boolean;
};

function KanbanCard({
  column,
  index,
  issues,
  columns,
  canManageColumns,
  projectId,
  userId,
  members,
  orgId,
  isDemoUser,
}: KanbanCardProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isMutating = useIsMutating();
  const isFetchingProject = useIsFetching({ queryKey: ['projects'] });
  const [openCreateIssueForm, setOpenCreateIssueForm] = useState(false);

  const onOpenCreateIssueForm = () => {
    setOpenCreateIssueForm(true);
  };

  const onCloseCreateIssueForm = () => {
    setOpenCreateIssueForm(false);
  };

  return (
    <Draggable
      draggableId={column._id}
      index={index}
      isDragDisabled={
        !canManageColumns || isMutating > 0 || isFetchingProject > 0
      }
    >
      {(columnProvided, columnSnapshot) => (
        <div
          ref={columnProvided.innerRef}
          {...columnProvided.draggableProps}
          className={styles.column}
        >
          <Card
            p={5}
            radius="md"
            className={
              columnSnapshot.isDragging
                ? `${styles.card} ${styles.dragging}`
                : styles.card
            }
          >
            <div className={styles.header}>
              <h2
                className={
                  canManageColumns
                    ? `${styles.title} ${styles['drag-handle']}`
                    : styles.title
                }
                {...columnProvided.dragHandleProps}
                aria-label={
                  canManageColumns
                    ? `${column.name} column. Press space to move this column.`
                    : undefined
                }
                title={
                  canManageColumns ? 'Drag to reorder this column' : undefined
                }
              >
                {canManageColumns && (
                  <GripVertical
                    size={14}
                    className={styles.grip}
                    aria-hidden="true"
                  />
                )}
                <span className={styles.name}>{column.name}</span>
                <span
                  className={styles.count}
                  title={
                    issues.length === column.issues.length
                      ? `${issues.length} issues`
                      : `${issues.length} of ${column.issues.length} issues match the filters`
                  }
                >
                  {issues.length === column.issues.length
                    ? issues.length
                    : `${issues.length}/${column.issues.length}`}
                </span>
                {column.isDoneColumn && (
                  <Tooltip
                    label="Completion column: issues here count as done"
                    withArrow
                    openDelay={300}
                  >
                    <span className={styles.done}>
                      <CircleCheck size={16} aria-label="Completion column" />
                    </span>
                  </Tooltip>
                )}
              </h2>
              {canManageColumns && projectId && (
                <ColumnMenu
                  column={column}
                  columns={columns}
                  projectId={projectId}
                  orgId={orgId}
                />
              )}
            </div>
            <Droppable droppableId={column._id} type={ISSUE_DND_TYPE}>
              {(provided, snapshot) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={
                    snapshot.isDraggingOver
                      ? `${styles['issues-container']} ${styles.over}`
                      : styles['issues-container']
                  }
                >
                  {issues.map((issue, issueIndex) => (
                    <IssueCard
                      key={issue._id}
                      id={issue._id}
                      index={issueIndex}
                      title={issue.title}
                      type={issue.type}
                      priority={issue.priority}
                      assigneeId={issue.assignee}
                      dueDate={issue.dueDate}
                      isCompleted={column.isDoneColumn}
                      members={members}
                      onClick={() => {
                        if (isMutating > 0) return;
                        const next = new URLSearchParams(searchParams);
                        next.set('selectedIssue', issue._id);
                        setSearchParams(next);
                      }}
                    />
                  ))}
                  {issues.length === 0 && !snapshot.isDraggingOver && (
                    <p className={styles.empty}>
                      {column.issues.length === 0
                        ? 'No issues yet. Create one below or drag a card here.'
                        : 'No issues in this column match the current filters.'}
                    </p>
                  )}
                  {provided.placeholder}
                  {!openCreateIssueForm && (
                    <CreateIssueBtn
                      onOpenCreateIssueForm={onOpenCreateIssueForm}
                    />
                  )}
                  {openCreateIssueForm && (
                    <CreateIssueForm
                      onCloseCreateIssueForm={onCloseCreateIssueForm}
                      status={toIssueStatus(column.name)}
                      columnId={column._id}
                      projectId={projectId}
                      userId={userId}
                      orgId={orgId}
                      isDemoUser={isDemoUser}
                    />
                  )}
                </div>
              )}
            </Droppable>
          </Card>
        </div>
      )}
    </Draggable>
  );
}

export default KanbanCard;
