import { fireEvent, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { customAxios } from 'lib/axios';
import { getHiddenFileInput, renderWithProviders } from 'test-utils/render';
import { formatFileSize, validateAttachmentFile } from 'utils/attachments';

import IssueAttachments from '.';

jest.mock('lib/axios', () => ({
  customAxios: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));

const mockedAxios = customAxios as unknown as Record<
  'get' | 'post' | 'delete',
  jest.Mock
>;

const attachment = {
  _id: 'a1',
  issue: 'i1',
  fileName: 'design-spec.pdf',
  mimeType: 'application/pdf',
  extension: '.pdf',
  size: 2048,
  createdAt: new Date().toISOString(),
  uploader: { _id: 'u1', firstName: 'Ana', lastName: 'Lee' },
  canDelete: true,
};

describe('attachment validation', () => {
  it('accepts allowed files and rejects others with a reason', () => {
    expect(validateAttachmentFile({ name: 'a.PDF', size: 10 })).toBeNull();
    expect(validateAttachmentFile({ name: 'a.exe', size: 10 })).toMatch(
      /not an allowed file type/
    );
    expect(validateAttachmentFile({ name: 'a.txt', size: 0 })).toMatch(
      /is empty/
    );
    expect(validateAttachmentFile({ name: 'a.txt', size: 11 }, 10)).toMatch(
      /larger than/
    );
  });

  it('formats file sizes', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('IssueAttachments', () => {
  afterEach(() => jest.clearAllMocks());

  it('lists attachments with name, type, size and uploader', async () => {
    mockedAxios.get.mockResolvedValue({ data: [attachment] });
    renderWithProviders(<IssueAttachments issueId="i1" />);
    expect(await screen.findByText('design-spec.pdf')).toBeInTheDocument();
    expect(screen.getByText(/PDF · 2.0 KB · Ana Lee/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove design-spec.pdf' })
    ).toBeInTheDocument();
  });

  it('rejects disallowed files without uploading them', async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });
    renderWithProviders(<IssueAttachments issueId="i1" />);
    await screen.findByText('No attachments');
    const input = getHiddenFileInput();
    fireEvent.change(input, {
      target: {
        files: [
          new File(['MZ'], 'tool.exe', { type: 'application/octet-stream' }),
        ],
      },
    });
    expect(
      await screen.findByText('tool.exe is not an allowed file type')
    ).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('uploads allowed files and adds them to the list', async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });
    mockedAxios.post.mockResolvedValue({
      data: {
        ...attachment,
        _id: 'a2',
        fileName: 'notes.txt',
        extension: '.txt',
        size: 5,
      },
    });
    renderWithProviders(<IssueAttachments issueId="i1" />);
    await screen.findByText('No attachments');
    const input = getHiddenFileInput();
    fireEvent.change(input, {
      target: {
        files: [new File(['hello'], 'notes.txt', { type: 'text/plain' })],
      },
    });
    await waitFor(() => expect(mockedAxios.post).toHaveBeenCalledTimes(1));
    const [url, body] = mockedAxios.post.mock.calls[0] as [string, FormData];
    expect(url).toBe('/issues/i1/attachments');
    expect(body).toBeInstanceOf(FormData);
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
  });

  it('asks for confirmation before removing a file', async () => {
    mockedAxios.get.mockResolvedValue({ data: [attachment] });
    mockedAxios.delete.mockResolvedValue({});
    renderWithProviders(<IssueAttachments issueId="i1" />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove design-spec.pdf' })
    );
    expect(screen.getByText('Remove this file?')).toBeInTheDocument();
    expect(mockedAxios.delete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() =>
      expect(mockedAxios.delete).toHaveBeenCalledWith(
        '/issues/i1/attachments/a1'
      )
    );
  });
});
