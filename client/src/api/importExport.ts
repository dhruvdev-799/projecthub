import { useMutation, useQueryClient } from '@tanstack/react-query';

import { saveBlob } from 'api/attachments';
import { customAxios } from 'lib/axios';
import { refetchUserOnError } from 'utils/refetchUserOnError';

export type ExportFormat = 'csv' | 'json';

/** Reads the file name from a Content-Disposition header. */
export const fileNameFromDisposition = (
  header: string | undefined,
  fallback: string
) => {
  const match = header?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  return match ? decodeURIComponent(match[1]) : fallback;
};

/** Downloads a project's issues; returns how many issues were exported. */
export const exportProjectIssues = async (
  projectId: string,
  format: ExportFormat
) => {
  const response = await customAxios.get<Blob>(
    `/projects/${projectId}/export?format=${format}`,
    { responseType: 'blob' }
  );
  const fileName = fileNameFromDisposition(
    response.headers['content-disposition'],
    `projecthub-issues.${format}`
  );
  saveBlob(response.data, fileName);
  return Number(response.headers['x-issue-count'] ?? 0);
};

export type ImportTarget =
  | 'title'
  | 'description'
  | 'type'
  | 'priority'
  | 'status'
  | 'assignee'
  | 'dueDate'
  | 'createdAt'
  | 'externalKey';

export type FieldMapping = Partial<Record<ImportTarget, number | null>>;
export type StatusMapping = Record<string, string | null>;
export type ImportOptions = { appendUnmappedToDescription: boolean };

export type ImportRow = {
  rowNumber: number;
  data: {
    title: string;
    description: string;
    type: 'task' | 'story' | 'bug';
    priority: 'low' | 'medium' | 'high';
    columnId: string | null;
    columnName: string | null;
    assigneeId: string | null;
    assigneeName: string | null;
    dueDate: string | null;
    createdAt: string | null;
    externalKey: string | null;
  };
  errors: string[];
  warnings: string[];
};

export type ImportPreview = {
  headers: { index: number; name: string; sample: string }[];
  targets: { target: ImportTarget; label: string; required: boolean }[];
  mapping: FieldMapping;
  suggestedMapping: FieldMapping;
  statuses: { value: string; count: number; columnId: string | null }[];
  columns: { _id: string; name: string }[];
  unsupported: { index: number; name: string; reason: string }[];
  mappingErrors: string[];
  rows: ImportRow[];
  previewLimit: number;
  summary: {
    total: number;
    valid: number;
    invalid: number;
    withWarnings: number;
  };
};

export type ImportResult = {
  batchId: string;
  summary: {
    total: number;
    imported: number;
    rejected: number;
    withWarnings: number;
  };
  imported: {
    rowNumber: number;
    title: string;
    issueId: string;
    column: string | null;
    warnings: string[];
  }[];
  rejected: { rowNumber: number; title: string; errors: string[] }[];
};

type ImportRequest = {
  file: File;
  mapping?: FieldMapping;
  statusMapping?: StatusMapping;
  options?: ImportOptions;
};

export const buildImportForm = (
  { file, mapping, statusMapping, options }: ImportRequest,
  dryRun: boolean
) => {
  const form = new FormData();
  form.append('file', file);
  if (mapping) form.append('mapping', JSON.stringify(mapping));
  if (statusMapping) form.append('statusMapping', JSON.stringify(statusMapping));
  if (options) form.append('options', JSON.stringify(options));
  form.append('dryRun', String(dryRun));
  return form;
};

export const usePreviewJiraImport = (projectId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (request: ImportRequest) => {
      const { data } = await customAxios.post<ImportPreview>(
        `/projects/${projectId}/import/jira`,
        buildImportForm(request, true)
      );
      return data;
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

export const useRunJiraImport = (projectId: string, orgId?: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (request: ImportRequest) => {
      const { data } = await customAxios.post<ImportResult>(
        `/projects/${projectId}/import/jira`,
        buildImportForm(request, false)
      );
      return data;
    },
    onSuccess: () => {
      // eslint-disable-next-line @typescript-eslint/no-floating-promises
      queryClient.invalidateQueries({ queryKey: ['projects', projectId] });
      if (orgId) {
        // eslint-disable-next-line @typescript-eslint/no-floating-promises
        queryClient.invalidateQueries({ queryKey: ['org', orgId] });
      }
    },
    onError: (err) => refetchUserOnError(err, queryClient),
  });
};

/** Statuses in the file that still need a board column. */
export const unmappedStatuses = (
  statuses: ImportPreview['statuses'],
  statusMapping: StatusMapping
) => statuses.filter((status) => !statusMapping[status.value]);
