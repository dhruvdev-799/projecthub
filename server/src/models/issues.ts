import { Schema, model, Types } from 'mongoose';

export interface IIssue {
  project: Types.ObjectId;
  type: 'task' | 'story' | 'bug';
  priority: 'low' | 'medium' | 'high';
  // Lowercased name of the board column the issue belongs to
  status: string;
  title: string;
  description?: string;
  reporter: Types.ObjectId;
  assignee?: Types.ObjectId;
  dueDate?: Date;
  completedAt?: Date;
  createdAt?: Date;
  expireAt?: Date;
  // Set for issues created by an import (e.g. from a Jira CSV export)
  importSource?: {
    system: 'jira';
    key?: string;
    keyLower?: string;
    batchId: string;
    importedAt: Date;
  };
}

const issueSchema = new Schema<IIssue>(
  {
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    type: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      enum: ['task', 'story', 'bug'],
    },
    priority: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      enum: ['low', 'medium', 'high'],
    },
    status: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
    },
    description: {
      type: String,
      trim: true,
    },
    reporter: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignee: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    dueDate: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
    expireAt: {
      type: Date,
      expires: 0,
    },
    importSource: {
      type: {
        system: { type: String, enum: ['jira'], required: true },
        key: { type: String, trim: true },
        keyLower: { type: String, trim: true, lowercase: true },
        batchId: { type: String, required: true },
        importedAt: { type: Date, required: true },
      },
      required: false,
      _id: false,
    },
  },
  {
    timestamps: true,
  }
);

// Used to detect issues that were already imported into a project
issueSchema.index(
  { project: 1, 'importSource.keyLower': 1 },
  { partialFilterExpression: { 'importSource.keyLower': { $exists: true } } }
);

const Issue = model<IIssue>('Issue', issueSchema);

export default Issue;
