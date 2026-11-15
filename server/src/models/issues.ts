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
  },
  {
    timestamps: true,
  }
);

const Issue = model<IIssue>('Issue', issueSchema);

export default Issue;
