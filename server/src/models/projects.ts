import { Schema, model, Types } from 'mongoose';

import Issue from './issues';
import User from './users';

export interface IColumn {
  _id: Types.ObjectId;
  name: string;
  issues: Types.ObjectId[];
  isDoneColumn: boolean;
}

export interface IProject {
  name: string;
  members: Types.ObjectId[];
  description: string;
  category: 'business' | 'marketing' | 'software';
  /*
  Board columns in display order. Each column stores the ordered IDs of the
  issues it contains. Projects created before custom columns existed are
  migrated lazily from the legacy arrays below (see utils/columns.ts).
  */
  columns: IColumn[];
  /*
  Legacy fixed-column arrays. Kept (never deleted) so existing data is
  preserved, but no longer written to once a project has `columns`.
  */
  todoIssues?: Types.ObjectId[];
  inReviewIssues?: Types.ObjectId[];
  inProgressIssues?: Types.ObjectId[];
  completedIssues?: Types.ObjectId[];
  expireAt?: Date;
}

const columnSchema = new Schema<IColumn>({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 30,
  },
  issues: [
    {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
    },
  ],
  isDoneColumn: {
    type: Boolean,
    default: false,
  },
});

const projectSchema = new Schema<IProject>({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
  },
  members: {
    type: [
      {
        type: Schema.Types.ObjectId,
        ref: User,
        required: true,
      },
    ],
    validate: {
      validator(array: Types.ObjectId[]) {
        return array.length > 0;
      },
      message: () => 'members should not be empty',
    },
  },
  description: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
  },
  category: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    enum: ['business', 'marketing', 'software'],
  },
  columns: {
    type: [columnSchema],
    default: [],
  },
  todoIssues: [
    {
      type: Schema.Types.ObjectId,
      ref: Issue,
    },
  ],
  inReviewIssues: [
    {
      type: Schema.Types.ObjectId,
      ref: Issue,
    },
  ],
  inProgressIssues: [
    {
      type: Schema.Types.ObjectId,
      ref: Issue,
    },
  ],
  completedIssues: [
    {
      type: Schema.Types.ObjectId,
      ref: Issue,
    },
  ],
  expireAt: {
    type: Date,
    expires: 0,
  },
});

const Project = model<IProject>('Project', projectSchema);

export default Project;
