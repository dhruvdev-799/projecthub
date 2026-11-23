import { fireEvent, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { buildImportForm, unmappedStatuses } from 'api/importExport';
import { customAxios } from 'lib/axios';
import { getHiddenFileInput, renderWithProviders } from 'test-utils/render';

import { JiraImportPage, validateImportFile } from './JiraImportPage';

jest.mock('lib/axios', () => ({
  customAxios: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('hooks/useUser', () => ({
  useUser: () => ({
    user: {
      _id: 'u1',
      role: 'admin',
      org: { _id: 'o1' },
      firstName: 'Ana',
      lastName: 'Lee',
    },
  }),
}));

const mockedAxios = customAxios as unknown as {
  get: jest.Mock;
  post: jest.Mock;
};

const preview = {
  headers: [
    { index: 0, name: 'Summary', sample: 'Login bug' },
    { index: 1, name: 'Status', sample: 'Blocked' },
  ],
  targets: [
    { target: 'title', label: 'Title (Summary)', required: true },
    { target: 'status', label: 'Status (board column)', required: false },
  ],
  mapping: { title: 0, status: 1 },
  suggestedMapping: { title: 0, status: 1 },
  statuses: [{ value: 'Blocked', count: 2, columnId: null }],
  columns: [
    { _id: 'c1', name: 'To Do' },
    { _id: 'c2', name: 'Done' },
  ],
  unsupported: [{ index: 2, name: 'Labels', reason: 'not imported' }],
  mappingErrors: [],
  rows: [
    {
      rowNumber: 2,
      data: { title: '', columnName: null, assigneeName: null },
      errors: ['Title (Summary) is empty'],
      warnings: [],
    },
  ],
  previewLimit: 200,
  summary: { total: 2, valid: 1, invalid: 1, withWarnings: 0 },
};

describe('Jira import helpers', () => {
  it('validates the selected file before uploading', () => {
    expect(validateImportFile({ name: 'jira.csv', size: 100 })).toBeNull();
    expect(validateImportFile({ name: 'jira.xlsx', size: 100 })).toMatch(
      /\.csv/
    );
    expect(validateImportFile({ name: 'jira.csv', size: 0 })).toMatch(/empty/);
    expect(
      validateImportFile({ name: 'jira.csv', size: 6 * 1024 * 1024 })
    ).toMatch(/larger/);
  });

  it('lists statuses that still need a column', () => {
    const statuses = [
      { value: 'Open', count: 1, columnId: 'c1' },
      { value: 'Blocked', count: 2, columnId: null },
    ];
    expect(unmappedStatuses(statuses, { Open: 'c1', Blocked: null })).toEqual([
      statuses[1],
    ]);
  });

  it('builds the multipart request', () => {
    const file = new File(['a'], 'jira.csv');
    const form = buildImportForm(
      { file, mapping: { title: 0 }, statusMapping: { Open: 'c1' } },
      true
    );
    expect(form.get('file')).toBeInstanceOf(File);
    expect(form.get('mapping')).toBe('{"title":0}');
    expect(form.get('statusMapping')).toBe('{"Open":"c1"}');
    expect(form.get('dryRun')).toBe('true');
  });
});

describe('JiraImportPage', () => {
  afterEach(() => jest.clearAllMocks());

  it('previews the file and requires every status to be mapped', async () => {
    mockedAxios.get.mockResolvedValue({
      data: { _id: 'p1', name: 'Demo', members: [], columns: [] },
    });
    mockedAxios.post.mockResolvedValue({ data: preview });
    renderWithProviders(<JiraImportPage />, {
      route: '/projects/p1/import',
      path: '/projects/:projectId/import',
    });

    expect(
      await screen.findByText('Import from Jira into Demo')
    ).toBeInTheDocument();
    const input = getHiddenFileInput();
    fireEvent.change(input, {
      target: {
        files: [new File(['Summary,Status'], 'jira.csv', { type: 'text/csv' })],
      },
    });

    await waitFor(() => expect(mockedAxios.post).toHaveBeenCalledTimes(1));
    const [url, form] = mockedAxios.post.mock.calls[0] as [string, FormData];
    expect(url).toBe('/projects/p1/import/jira');
    expect(form.get('dryRun')).toBe('true');

    expect(await screen.findByText('Blocked (2 issues)')).toBeInTheDocument();
    expect(screen.getByText('Labels')).toBeInTheDocument();
    // An unmapped status blocks the next step
    expect(screen.getByRole('button', { name: 'Check issues' })).toBeDisabled();
  });

  it('rejects non-CSV files before uploading', async () => {
    mockedAxios.get.mockResolvedValue({
      data: { _id: 'p1', name: 'Demo', members: [], columns: [] },
    });
    renderWithProviders(<JiraImportPage />, {
      route: '/projects/p1/import',
      path: '/projects/:projectId/import',
    });
    await screen.findByText('Import from Jira into Demo');
    const input = getHiddenFileInput();
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'jira.xlsx')] },
    });
    expect(
      await screen.findByText('Choose a .csv file exported from Jira')
    ).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});
