import { Button, Menu } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Edit,
  FileExport,
  FileImport,
  Minus,
  Trash,
  Users,
} from 'tabler-icons-react';

import { useIssueExport } from 'components/ExportImportMenu';
import { Project } from 'types';

import styles from './ActionsBtn.module.css';
import DeleteProjectModal from './DeleteProjectModal';
import EditProjectModal from './EditProjectModal';

type ActionsBtnProps = {
  project: Project;
  orgId: string | undefined;
};

function ActionsBtn({ project, orgId }: ActionsBtnProps) {
  const [editModalOpened, setEditModalOpened] = useState(false);
  const [deleteModalOpened, setDeleteModalOpened] = useState(false);
  const navigate = useNavigate();
  const { exporting, handleExport } = useIssueExport(project._id, project.name);

  return (
    <>
      <Menu>
        <Menu.Target>
          <Button
            variant="outline"
            rightIcon={<ChevronDown size={16} />}
            pl={10}
            pr={6}
            miw={95}
            loading={exporting !== null}
          >
            Actions
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item
            icon={<Edit size={18} />}
            onClick={() => setEditModalOpened(true)}
          >
            Edit Project
          </Menu.Item>
          <Menu.Item
            icon={<Users size={18} />}
            className={styles['not-implemented']}
            onClick={() =>
              showNotification({
                title: 'Unavailable',
                message: 'This feature is not available in demo.',
                icon: <Minus />,
                color: 'red',
              })
            }
          >
            Manage Members
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item
            icon={<FileExport size={18} />}
            onClick={() => handleExport('csv')}
          >
            Export issues (CSV)
          </Menu.Item>
          <Menu.Item
            icon={<FileExport size={18} />}
            onClick={() => handleExport('json')}
          >
            Export issues (JSON)
          </Menu.Item>
          <Menu.Item
            icon={<FileImport size={18} />}
            onClick={() => navigate(`/projects/${project._id}/import`)}
          >
            Import from Jira CSV
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item
            icon={<Trash size={18} />}
            color="red.8"
            onClick={() => setDeleteModalOpened(true)}
          >
            Delete Project
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <EditProjectModal
        opened={editModalOpened}
        onClose={() => setEditModalOpened(false)}
        project={project}
        orgId={orgId}
      />
      <DeleteProjectModal
        opened={deleteModalOpened}
        onClose={() => setDeleteModalOpened(false)}
        projectId={project._id}
        orgId={orgId}
      />
    </>
  );
}

export default ActionsBtn;
