const toNumber = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const uploadConfig = {
  // Maximum size of one attachment (MAX_UPLOAD_SIZE_MB, default 10 MB)
  maxAttachmentBytes:
    toNumber(process.env.MAX_UPLOAD_SIZE_MB, 10) * 1024 * 1024,
  // Maximum attachments per issue (MAX_ATTACHMENTS_PER_ISSUE, default 20)
  maxAttachmentsPerIssue: toNumber(process.env.MAX_ATTACHMENTS_PER_ISSUE, 20),
  // Maximum Jira CSV size (MAX_IMPORT_SIZE_MB, default 5 MB)
  maxImportBytes: toNumber(process.env.MAX_IMPORT_SIZE_MB, 5) * 1024 * 1024,
};
