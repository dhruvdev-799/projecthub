import path from 'path';

/*
Explicit allowlist of attachment types. A file is accepted only if its
extension is listed, its declared MIME type matches that extension, and its
content matches the expected file signature (or is plain text for text
types). SVG, HTML, scripts and executables are deliberately not allowed.
*/

type AllowedType = {
  mimeTypes: string[];
  // Checks the first bytes of the file
  signature: 'pdf' | 'png' | 'jpeg' | 'gif' | 'webp' | 'zip' | 'text';
  label: string;
};

export const ALLOWED_ATTACHMENT_TYPES: Record<string, AllowedType> = {
  '.pdf': { mimeTypes: ['application/pdf'], signature: 'pdf', label: 'PDF' },
  '.png': { mimeTypes: ['image/png'], signature: 'png', label: 'PNG image' },
  '.jpg': { mimeTypes: ['image/jpeg'], signature: 'jpeg', label: 'JPEG image' },
  '.jpeg': {
    mimeTypes: ['image/jpeg'],
    signature: 'jpeg',
    label: 'JPEG image',
  },
  '.gif': { mimeTypes: ['image/gif'], signature: 'gif', label: 'GIF image' },
  '.webp': {
    mimeTypes: ['image/webp'],
    signature: 'webp',
    label: 'WebP image',
  },
  '.txt': { mimeTypes: ['text/plain'], signature: 'text', label: 'Text' },
  '.md': {
    mimeTypes: ['text/markdown', 'text/x-markdown', 'text/plain'],
    signature: 'text',
    label: 'Markdown',
  },
  '.csv': {
    mimeTypes: ['text/csv', 'application/vnd.ms-excel', 'text/plain'],
    signature: 'text',
    label: 'CSV',
  },
  '.json': {
    mimeTypes: ['application/json', 'text/plain'],
    signature: 'text',
    label: 'JSON',
  },
  '.docx': {
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    signature: 'zip',
    label: 'Word document',
  },
  '.xlsx': {
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    signature: 'zip',
    label: 'Excel spreadsheet',
  },
  '.pptx': {
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ],
    signature: 'zip',
    label: 'PowerPoint presentation',
  },
};

export const ALLOWED_EXTENSIONS = Object.keys(ALLOWED_ATTACHMENT_TYPES);

const startsWith = (buffer: Buffer, bytes: number[], offset = 0) =>
  buffer.length >= offset + bytes.length &&
  bytes.every((byte, i) => buffer[offset + i] === byte);

const ascii = (text: string) => Array.from(text).map((c) => c.charCodeAt(0));

/** Text files must decode as UTF-8 without NUL bytes (i.e. not binary). */
const looksLikeText = (buffer: Buffer) => {
  const sample = buffer.subarray(0, 8192);
  if (sample.includes(0)) return false;
  return !sample.toString('utf8').includes('�');
};

export const matchesSignature = (
  buffer: Buffer,
  signature: AllowedType['signature']
) => {
  switch (signature) {
    case 'pdf':
      return startsWith(buffer, ascii('%PDF-'));
    case 'png':
      return startsWith(
        buffer,
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
      );
    case 'jpeg':
      return startsWith(buffer, [0xff, 0xd8, 0xff]);
    case 'gif':
      return (
        startsWith(buffer, ascii('GIF87a')) ||
        startsWith(buffer, ascii('GIF89a'))
      );
    case 'webp':
      return (
        startsWith(buffer, ascii('RIFF')) &&
        startsWith(buffer, ascii('WEBP'), 8)
      );
    case 'zip':
      return startsWith(buffer, [0x50, 0x4b, 0x03, 0x04]);
    case 'text':
      return looksLikeText(buffer);
    default:
      return false;
  }
};

const MAX_NAME_LENGTH = 120;

/**
 * Makes a safe display name from an untrusted filename: strips any path,
 * control and reserved characters, and limits the length. It is only ever
 * shown to users; files are stored under a random generated name.
 */
export const sanitizeFilename = (originalName: string) => {
  const base = path.basename(originalName.replace(/\\/g, '/'));
  const cleaned = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  if (!cleaned) return 'file';
  if (cleaned.length <= MAX_NAME_LENGTH) return cleaned;
  const ext = path.extname(cleaned).slice(0, 10);
  return `${cleaned.slice(0, MAX_NAME_LENGTH - ext.length)}${ext}`;
};

export type AttachmentCheck =
  | { ok: true; extension: string; mimeType: string; displayName: string }
  | { ok: false; status: number; message: string };

export const validateAttachment = ({
  originalName,
  mimeType,
  size,
  buffer,
  maxBytes,
}: {
  originalName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
  maxBytes: number;
}): AttachmentCheck => {
  if (size === 0 || buffer.length === 0) {
    return { ok: false, status: 400, message: 'The file is empty' };
  }
  if (size > maxBytes) {
    return { ok: false, status: 413, message: 'The file is too large' };
  }

  const displayName = sanitizeFilename(originalName);
  const extension = path.extname(displayName).toLowerCase();
  const allowed = ALLOWED_ATTACHMENT_TYPES[extension];
  if (!allowed) {
    return {
      ok: false,
      status: 415,
      message: `This file type is not allowed. Allowed types: ${ALLOWED_EXTENSIONS.join(
        ', '
      )}`,
    };
  }

  const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
  if (!allowed.mimeTypes.includes(normalizedMime)) {
    return {
      ok: false,
      status: 415,
      message: `The file type does not match its ${extension} extension`,
    };
  }

  if (!matchesSignature(buffer, allowed.signature)) {
    return {
      ok: false,
      status: 415,
      message: `The file content does not look like a valid ${allowed.label}`,
    };
  }

  // Store the canonical MIME type for the extension, not the client's value
  return {
    ok: true,
    extension,
    mimeType: allowed.mimeTypes[0],
    displayName,
  };
};
