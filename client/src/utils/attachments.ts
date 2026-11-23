/*
Mirrors the server's attachment allowlist so users get instant feedback.
The server validates every upload again (extension, MIME type and content).
*/
export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.docx',
  '.xlsx',
  '.pptx',
];

const maxMb = Number(process.env.REACT_APP_MAX_UPLOAD_SIZE_MB);
export const MAX_ATTACHMENT_BYTES =
  (Number.isFinite(maxMb) && maxMb > 0 ? maxMb : 10) * 1024 * 1024;

export const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const getExtension = (fileName: string) => {
  const index = fileName.lastIndexOf('.');
  return index > 0 ? fileName.slice(index).toLowerCase() : '';
};

/** Returns an error message, or null if the file may be uploaded. */
export const validateAttachmentFile = (
  file: Pick<File, 'name' | 'size'>,
  maxBytes = MAX_ATTACHMENT_BYTES
) => {
  if (file.size === 0) return `${file.name} is empty`;
  if (file.size > maxBytes) {
    return `${file.name} is larger than ${formatFileSize(maxBytes)}`;
  }
  if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(getExtension(file.name))) {
    return `${file.name} is not an allowed file type`;
  }
  return null;
};
