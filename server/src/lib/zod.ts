import { z } from 'zod';

import { DUE_DATE_ERROR, isValidDueDate } from 'utils/dueDate';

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

// Optional due date: an ISO date string, or null / omitted for "no due date"
const dueDate = z
  .union([
    z.null(),
    z.string().refine(isValidDueDate, { message: DUE_DATE_ERROR }),
  ])
  .optional();

const issueType = z.enum(['task', 'story', 'bug'], {
  errorMap: () => ({ message: 'Type must be task, story or bug' }),
});

const issuePriority = z.enum(['low', 'medium', 'high'], {
  errorMap: () => ({ message: 'Priority must be low, medium or high' }),
});

const issueTitle = z
  .string({ required_error: 'Title is required' })
  .trim()
  .min(1, 'Title is required');

export const createIssueSchema = z
  .object({
    project: objectId,
    title: issueTitle,
    type: issueType,
    priority: issuePriority,
    status: z.string().trim().min(1).optional(),
    columnId: objectId.optional(),
    reporter: objectId,
    assignee: objectId.nullable().optional(),
    description: z.string().optional(),
    dueDate,
    isDemo: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.status || data.columnId), {
    message: 'A status or columnId is required',
    path: ['status'],
  });

export const updateIssueSchema = z.object({
  title: issueTitle,
  type: issueType,
  priority: issuePriority,
  status: z.string().trim().min(1, 'Status is required'),
  description: z.string().nullable().optional(),
  reporter: objectId,
  assignee: objectId.nullable().optional(),
  dueDate,
  updatedFields: z.array(z.string()),
  userId: objectId,
});

export const commentSchema = z.object({
  body: z
    .string({ required_error: 'Comment cannot be empty' })
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(5000, 'Comment must be 5000 characters or fewer'),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(320),
});

export const passwordResetConfirmSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, 'This reset link is invalid'),
  password: z
    .string()
    .min(8, 'Password must contain at least 8 characters')
    .max(128, 'Password must be 128 characters or fewer'),
});

const userRole = z.enum(['admin', 'project manager', 'member'], {
  errorMap: () => ({
    message: 'Role must be admin, project manager or member',
  }),
});

export const updateUserRoleSchema = z.object({ role: userRole });

export const addMemberSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(320),
  role: userRole,
  position: z.string().trim().min(1, 'Enter a position').max(100),
});

export const updateMemberSchema = z
  .object({
    role: userRole.optional(),
    position: z.string().trim().min(1, 'Enter a position').max(100)
.optional(),
  })
  .refine((data) => data.role !== undefined || data.position !== undefined, {
    message: 'Nothing to update',
  });

export const projectMembersSchema = z.object({
  members: z
    .array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid member ID'))
    .min(1, 'A project needs at least one member'),
});

export const inviteMemberSchema = z.object({
  firstName: z.string().trim().min(1, 'Enter a first name').max(100),
  lastName: z.string().trim().min(1, 'Enter a last name').max(100),
  email: z.string().trim().email('Enter a valid email address').max(320),
  role: userRole,
  position: z.string().trim().max(100).optional(),
  projectIds: z
    .array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid project'))
    .max(50)
    .optional(),
});

export const acceptInvitationSchema = z.object({
  password: z
    .string()
    .min(8, 'Password must contain at least 8 characters')
    .max(128, 'Password must be 128 characters or fewer'),
});
