import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  FileButton,
  Group,
  List,
  SegmentedControl,
  Select,
  Stack,
  Stepper,
  Table,
  Text,
} from '@mantine/core';
import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  FileImport,
  InfoCircle,
  Upload,
} from 'tabler-icons-react';

import {
  FieldMapping,
  ImportOptions,
  ImportPreview,
  ImportResult,
  StatusMapping,
  unmappedStatuses,
  usePreviewJiraImport,
  useRunJiraImport,
} from 'api/importExport';
import { useGetProject } from 'api/projects/getProject';
import EmptyState from 'components/EmptyState';
import MainHeading from 'components/MainHeading';
import NotFound from 'components/NotFound';
import { useUser } from 'hooks/useUser';
import { formatFileSize } from 'utils/attachments';
import { getApiErrorMessage } from 'utils/columns';

import styles from './JiraImportPage.module.css';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const NOT_IMPORTED = 'none';

/** Client-side check before the file is sent to the server. */
export const validateImportFile = (file: Pick<File, 'name' | 'size'>) => {
  if (!/\.csv$/i.test(file.name)) return 'Choose a .csv file exported from Jira';
  if (file.size === 0) return 'The file is empty';
  if (file.size > MAX_IMPORT_BYTES) {
    return `The file is larger than ${formatFileSize(MAX_IMPORT_BYTES)}`;
  }
  return null;
};

const toStatusMapping = (preview: ImportPreview): StatusMapping =>
  Object.fromEntries(preview.statuses.map((s) => [s.value, s.columnId]));

export function JiraImportPage() {
  const { projectId = '' } = useParams();
  const { user } = useUser();
  const { data: project, isLoading } = useGetProject(projectId, user._id);
  const previewImport = usePreviewJiraImport(projectId);
  const runImport = useRunJiraImport(projectId, user.org?._id);

  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mapping, setMapping] = useState<FieldMapping>({});
  const [statusMapping, setStatusMapping] = useState<StatusMapping>({});
  const [options, setOptions] = useState<ImportOptions>({
    appendUnmappedToDescription: true,
  });
  const [rowFilter, setRowFilter] = useState<'all' | 'problems'>('problems');
  const [result, setResult] = useState<ImportResult | null>(null);

  const canImport = user.role === 'admin' || user.role === 'project manager';

  const requestError = previewImport.error ?? runImport.error;

  const loadPreview = (
    nextFile: File,
    nextMapping?: FieldMapping,
    nextStatus?: StatusMapping,
    onDone?: (data: ImportPreview) => void
  ) => {
    previewImport.mutate(
      {
        file: nextFile,
        mapping: nextMapping,
        statusMapping: nextStatus,
        options,
      },
      {
        onSuccess: (data) => {
          setPreview(data);
          setMapping(data.mapping);
          setStatusMapping(toStatusMapping(data));
          onDone?.(data);
        },
      }
    );
  };

  const handleFile = (selected: File | null) => {
    if (!selected) return;
    const error = validateImportFile(selected);
    setFileError(error);
    if (error) return;
    setFile(selected);
    setResult(null);
    loadPreview(selected, undefined, undefined, () => setStep(1));
  };

  const columnOptions = useMemo(
    () => [
      { value: NOT_IMPORTED, label: 'Not imported' },
      ...(preview?.headers ?? []).map((header) => ({
        value: String(header.index),
        label: header.sample
          ? `${header.name} (e.g. “${header.sample.slice(0, 30)}”)`
          : header.name,
      })),
    ],
    [preview]
  );

  const missingStatuses = preview
    ? unmappedStatuses(preview.statuses, statusMapping)
    : [];
  const titleMissing = typeof mapping.title !== 'number';

  const visibleRows = (preview?.rows ?? []).filter(
    (row) =>
      rowFilter === 'all' || row.errors.length > 0 || row.warnings.length > 0
  );

  if (isLoading) return null;
  if (!project) return <NotFound />;

  if (!canImport) {
    return (
      <>
        <MainHeading title="Import from Jira" />
        <EmptyState
          icon={<FileImport size={32} />}
          title="Only admins and project managers can import issues"
          description="Ask an admin or project manager of this project to run the import."
          action={
            <Button component={Link} to={`/projects/${projectId}`}>
              Back to board
            </Button>
          }
        />
      </>
    );
  }

  return (
    <>
      <MainHeading
        title={`Import from Jira into ${project.name}`}
        description="Bring issues across from a Jira CSV export. You can check and adjust everything before anything is imported."
        actions={
          <Button
            component={Link}
            to={`/projects/${projectId}`}
            variant="default"
          >
            Back to board
          </Button>
        }
      />

      {requestError && (
        <Alert
          color="red"
          icon={<AlertCircle size={18} />}
          mt="md"
          title="Something went wrong"
        >
          {getApiErrorMessage(requestError, 'Please try again.')}
        </Alert>
      )}

      <Stepper
        active={step}
        onStepClick={(next) => {
          if (next < step && step < 3) setStep(next);
        }}
        mt="lg"
        breakpoint="sm"
      >
        <Stepper.Step label="Upload" description="Jira CSV file">
          <Card withBorder radius="md" mt="md">
            <Stack spacing="sm">
              <Text weight={600}>Export your issues from Jira</Text>
              <List size="sm" type="ordered" spacing={4}>
                <List.Item>
                  In Jira, open
                  {' '}
                  <b>Filters → View all issues</b>
                  {' '}
                  and choose the
                  issues you want.
                </List.Item>
                <List.Item>
                  Select
                  {' '}
                  <b>Export → Export CSV (all fields)</b>
                  .
                </List.Item>
                <List.Item>
                  Upload that file here (up to 5 MB, 1000 issues).
                </List.Item>
              </List>
              <Group>
                <FileButton accept=".csv,text/csv" onChange={handleFile}>
                  {(props) => (
                    <Button
                      {...props}
                      leftIcon={<Upload size={16} />}
                      loading={previewImport.isLoading}
                    >
                      Choose Jira CSV file
                    </Button>
                  )}
                </FileButton>
                {file && (
                  <Text size="sm" color="dimmed">
                    {`${file.name} · ${formatFileSize(file.size)}`}
                  </Text>
                )}
              </Group>
              {fileError && (
                <Text size="sm" color="red.8" role="alert">
                  {fileError}
                </Text>
              )}
              <Text size="xs" color="dimmed">
                Your Jira credentials are never needed. Nothing is imported
                until you confirm on the review step.
              </Text>
            </Stack>
          </Card>
        </Stepper.Step>

        <Stepper.Step label="Map fields" description="Columns and statuses">
          {preview && (
            <Stack mt="md" spacing="md">
              <Card withBorder radius="md">
                <Text weight={600} mb={4}>
                  Fields
                </Text>
                <Text size="sm" color="dimmed" mb="sm">
                  Choose which column in your file fills each ProjectHub field.
                  Suggestions are based on the standard Jira column names.
                </Text>
                <div className={styles.grid}>
                  {preview.targets.map((target) => (
                    <Select
                      key={target.target}
                      label={target.label}
                      withAsterisk={target.required}
                      data={columnOptions}
                      value={
                        typeof mapping[target.target] === 'number'
                          ? String(mapping[target.target])
                          : NOT_IMPORTED
                      }
                      onChange={(value) =>
                        setMapping((prev) => ({
                          ...prev,
                          [target.target]:
                            !value || value === NOT_IMPORTED
                              ? null
                              : Number(value),
                        }))
                      }
                      error={
                        target.required && titleMissing
                          ? 'A title column is required'
                          : undefined
                      }
                      searchable
                    />
                  ))}
                </div>
              </Card>

              {preview.statuses.length > 0 && (
                <Card withBorder radius="md">
                  <Text weight={600} mb={4}>
                    Statuses
                  </Text>
                  <Text size="sm" color="dimmed" mb="sm">
                    Each Jira status must go into one of this project&apos;s
                    board columns.
                  </Text>
                  <div className={styles.grid}>
                    {preview.statuses.map((status) => (
                      <Select
                        key={status.value}
                        label={`${status.value} (${status.count} ${
                          status.count === 1 ? 'issue' : 'issues'
                        })`}
                        placeholder="Choose a column"
                        data={preview.columns.map((column) => ({
                          value: column._id,
                          label: column.name,
                        }))}
                        value={statusMapping[status.value] ?? null}
                        onChange={(value) =>
                          setStatusMapping((prev) => ({
                            ...prev,
                            [status.value]: value,
                          }))
                        }
                        error={
                          statusMapping[status.value]
                            ? undefined
                            : 'Choose a column'
                        }
                      />
                    ))}
                  </div>
                </Card>
              )}

              {preview.unsupported.length > 0 && (
                <Alert
                  icon={<InfoCircle size={18} />}
                  color="blue"
                  title="Columns without a ProjectHub field"
                >
                  <Text size="sm" mb="xs">
                    {preview.unsupported.map((u) => u.name).join(', ')}
                  </Text>
                  <Checkbox
                    label="Add these values to each issue's description so nothing is lost"
                    checked={options.appendUnmappedToDescription}
                    onChange={(e) =>
                      setOptions({
                        appendUnmappedToDescription: e.currentTarget.checked,
                      })
                    }
                  />
                </Alert>
              )}

              <Group position="right">
                <Button variant="default" onClick={() => setStep(0)}>
                  Choose another file
                </Button>
                <Button
                  disabled={titleMissing || missingStatuses.length > 0}
                  loading={previewImport.isLoading}
                  onClick={() =>
                    file &&
                    loadPreview(file, mapping, statusMapping, () => setStep(2))
                  }
                >
                  Check issues
                </Button>
              </Group>
            </Stack>
          )}
        </Stepper.Step>

        <Stepper.Step label="Review" description="Validation results">
          {preview && (
            <Stack mt="md" spacing="md">
              <Group spacing="sm">
                <Badge color="teal" size="lg" variant="light">
                  {`${preview.summary.valid} ready to import`}
                </Badge>
                <Badge color="red" size="lg" variant="light">
                  {`${preview.summary.invalid} will be skipped`}
                </Badge>
                <Badge color="orange" size="lg" variant="light">
                  {`${preview.summary.withWarnings} with warnings`}
                </Badge>
              </Group>
              {preview.mappingErrors.map((error) => (
                <Alert key={error} color="red" icon={<AlertCircle size={18} />}>
                  {error}
                </Alert>
              ))}
              <Group position="apart">
                <SegmentedControl
                  aria-label="Rows to show"
                  value={rowFilter}
                  onChange={(value) => setRowFilter(value as typeof rowFilter)}
                  data={[
                    { value: 'problems', label: 'Errors and warnings' },
                    { value: 'all', label: 'All rows' },
                  ]}
                />
                {preview.summary.total > preview.previewLimit && (
                  <Text size="xs" color="dimmed">
                    {`Showing the first ${preview.previewLimit} of ${preview.summary.total} rows`}
                  </Text>
                )}
              </Group>
              <div className={styles.tableWrap}>
                <Table verticalSpacing="xs" className={styles.table}>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Title</th>
                      <th>Column</th>
                      <th>Assignee</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td>{row.rowNumber}</td>
                        <td className={styles.title}>
                          {row.data.title || <i>(no title)</i>}
                        </td>
                        <td>{row.data.columnName ?? '—'}</td>
                        <td>{row.data.assigneeName ?? 'Unassigned'}</td>
                        <td>
                          {row.errors.length === 0 &&
                            row.warnings.length === 0 && (
                              <Text size="sm" color="teal.8">
                                Ready
                              </Text>
                            )}
                          {row.errors.map((error) => (
                            <Text key={error} size="sm" color="red.8">
                              <AlertCircle size={12} />
                              {' '}
                              {error}
                            </Text>
                          ))}
                          {row.warnings.map((warning) => (
                            <Text key={warning} size="sm" color="orange.8">
                              <AlertTriangle size={12} />
                              {' '}
                              {warning}
                            </Text>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                {visibleRows.length === 0 && (
                  <Text size="sm" color="dimmed" p="md" align="center">
                    No problems found. Every row is ready to import.
                  </Text>
                )}
              </div>
              <Group position="right">
                <Button variant="default" onClick={() => setStep(1)}>
                  Back to mapping
                </Button>
                <Button
                  disabled={
                    preview.summary.valid === 0 ||
                    preview.mappingErrors.length > 0
                  }
                  loading={runImport.isLoading}
                  onClick={() =>
                    file &&
                    runImport.mutate(
                      { file, mapping, statusMapping, options },
                      {
                        onSuccess: (data) => {
                          setResult(data);
                          setStep(3);
                        },
                      }
                    )
                  }
                >
                  {`Import ${preview.summary.valid} ${
                    preview.summary.valid === 1 ? 'issue' : 'issues'
                  }`}
                </Button>
              </Group>
            </Stack>
          )}
        </Stepper.Step>

        <Stepper.Completed>
          {result && (
            <Card withBorder radius="md" mt="md">
              <Group spacing="sm" mb="sm">
                <Check color="#2b8a3e" />
                <Text weight={700}>
                  {`Imported ${result.summary.imported} of ${result.summary.total} issues`}
                </Text>
              </Group>
              {result.rejected.length > 0 && (
                <>
                  <Text size="sm" weight={600} mt="sm">
                    {result.rejected.length === 1
                      ? '1 row was skipped:'
                      : `${result.rejected.length} rows were skipped:`}
                  </Text>
                  <List size="sm" spacing={2} mt={4}>
                    {result.rejected.map((row) => (
                      <List.Item key={row.rowNumber}>
                        {`Row ${row.rowNumber}${
                          row.title ? ` (${row.title})` : ''
                        }: ${row.errors.join('; ')}`}
                      </List.Item>
                    ))}
                  </List>
                </>
              )}
              <Group mt="lg">
                <Button component={Link} to={`/projects/${projectId}`}>
                  Open board
                </Button>
                <Button
                  variant="default"
                  onClick={() => {
                    setStep(0);
                    setFile(null);
                    setPreview(null);
                    setResult(null);
                  }}
                >
                  Import another file
                </Button>
              </Group>
            </Card>
          )}
        </Stepper.Completed>
      </Stepper>
    </>
  );
}
