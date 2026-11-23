import { fireEvent, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { fileNameFromDisposition } from 'api/importExport';
import { customAxios } from 'lib/axios';
import { renderWithProviders } from 'test-utils/render';

import ExportImportMenu from '.';

jest.mock('lib/axios', () => ({ customAxios: { get: jest.fn() } }));

const mockedAxios = customAxios as unknown as { get: jest.Mock };

describe('fileNameFromDisposition', () => {
  it('reads plain and RFC 5987 file names', () => {
    expect(
      fileNameFromDisposition('attachment; filename="issues.csv"', 'x')
    ).toBe('issues.csv');
    expect(
      fileNameFromDisposition(
        "attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.csv",
        'x'
      )
    ).toBe('résumé.csv');
    expect(fileNameFromDisposition(undefined, 'fallback.json')).toBe(
      'fallback.json'
    );
  });
});

describe('ExportImportMenu', () => {
  const createObjectURL = jest.fn(() => 'blob:mock');
  const revokeObjectURL = jest.fn();

  beforeAll(() => {
    Object.assign(URL, { createObjectURL, revokeObjectURL });
  });

  afterEach(() => jest.clearAllMocks());

  it('downloads a CSV export through the authenticated API', async () => {
    mockedAxios.get.mockResolvedValue({
      data: new Blob(['Issue ID,Title']),
      headers: {
        'content-disposition':
          'attachment; filename="projecthub-demo-issues.csv"',
        'x-issue-count': '3',
      },
    });
    const click = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    renderWithProviders(
      <ExportImportMenu projectId="p1" projectName="Demo" canImport={false} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export / Import' }));
    fireEvent.click(await screen.findByText('Export as CSV (spreadsheets)'));

    await waitFor(() =>
      expect(mockedAxios.get).toHaveBeenCalledWith(
        '/projects/p1/export?format=csv',
        { responseType: 'blob' }
      )
    );
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(createObjectURL).toHaveBeenCalled();
    click.mockRestore();
  });

  it('only shows the Jira import option to managers', async () => {
    const { unmount } = renderWithProviders(
      <ExportImportMenu projectId="p1" projectName="Demo" canImport={false} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export / Import' }));
    await screen.findByText('Export as JSON');
    expect(screen.queryByText('Import from Jira CSV…')).not.toBeInTheDocument();
    unmount();

    renderWithProviders(
      <ExportImportMenu projectId="p1" projectName="Demo" canImport />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export / Import' }));
    fireEvent.click(await screen.findByText('Import from Jira CSV…'));
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/projects/p1/import'
    );
  });
});
