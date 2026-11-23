import { Button, Menu } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ExclamationMark,
  FileExport,
  FileImport,
} from 'tabler-icons-react';

import { ExportFormat, exportProjectIssues } from 'api/importExport';
import { getApiErrorMessage } from 'utils/columns';

type ExportImportMenuProps = {
  projectId: string;
  projectName: string;
  // Importing changes the project, so only managers see it
  canImport: boolean;
  label?: string;
};

/** Downloads a project's issues and shows the outcome as a notification. */
export const useIssueExport = (projectId: string, projectName: string) => {
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  const handleExport = async (format: ExportFormat) => {
    setExporting(format);
    try {
      const count = await exportProjectIssues(projectId, format);
      showNotification({
        title: 'Export ready',
        message: `Downloaded ${count} ${
          count === 1 ? 'issue' : 'issues'
        } from ${projectName} as ${format.toUpperCase()}`,
        color: 'teal',
        icon: <Check />,
      });
    } catch (err) {
      showNotification({
        title: 'Export failed',
        message: getApiErrorMessage(err, 'The export could not be created.'),
        color: 'red',
        icon: <ExclamationMark />,
      });
    } finally {
      setExporting(null);
    }
  };

  return { exporting, handleExport };
};

/** "Export / Import" menu used on the project board. */
function ExportImportMenu({
  projectId,
  projectName,
  canImport,
  label = 'Export / Import',
}: ExportImportMenuProps) {
  const navigate = useNavigate();
  const { exporting, handleExport } = useIssueExport(projectId, projectName);

  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <Button
          variant="default"
          rightIcon={<ChevronDown size={16} />}
          loading={exporting !== null}
        >
          {label}
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Export issues</Menu.Label>
        <Menu.Item
          icon={<FileExport size={16} />}
          onClick={() => handleExport('csv')}
        >
          Export as CSV (spreadsheets)
        </Menu.Item>
        <Menu.Item
          icon={<FileExport size={16} />}
          onClick={() => handleExport('json')}
        >
          Export as JSON
        </Menu.Item>
        {canImport && (
          <>
            <Menu.Divider />
            <Menu.Label>Import issues</Menu.Label>
            <Menu.Item
              icon={<FileImport size={16} />}
              onClick={() => navigate(`/projects/${projectId}/import`)}
            >
              Import from Jira CSV…
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}

export default ExportImportMenu;
