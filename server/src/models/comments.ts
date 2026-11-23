import { model, Schema, Types } from 'mongoose';

export const COMMENT_MAX_LENGTH = 5000;

export interface IComment {
  issue: Types.ObjectId;
  project: Types.ObjectId;
  author: Types.ObjectId;
  body: string;
  editedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
  // Copied from demo issues so demo data expires together
  expireAt?: Date;
}

const commentSchema = new Schema<IComment>(
  {
    issue: {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true,
    },
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: COMMENT_MAX_LENGTH,
    },
    editedAt: {
      type: Date,
    },
    expireAt: {
      type: Date,
      expires: 0,
    },
  },
  { timestamps: true }
);

const Comment = model<IComment>('Comment', commentSchema);

export default Comment;
