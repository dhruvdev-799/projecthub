import { z } from 'zod';

export const registerSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  email: z.string().email(),
  password: z.string().min(6),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const updateUserOrgSchema = z.object({
  org: z.string().trim().min(1),
  position: z.string().trim().min(1),
  role: z.enum(['admin', 'project manager', 'member']),
});

export const updateUserProfileSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  position: z.string().trim().min(1),
});

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');

const columnName = z
  .string({ required_error: 'Column name is required' })
  .trim()
  .min(1, 'Column name is required')
  .max(30, 'Column name must be 30 characters or fewer');

export const createColumnSchema = z.object({
  name: columnName,
});

export const renameColumnSchema = z.object({
  name: columnName,
});

export const reorderColumnsSchema = z.object({
  columnIds: z
    .array(objectId)
    .min(1, 'columnIds must not be empty')
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'columnIds must not contain duplicates',
    }),
});

export const updateIssueStatusSchema = z.object({
  destinationColumnId: objectId,
  destinationIndex: z.number().int().min(0),
  userId: objectId,
});
