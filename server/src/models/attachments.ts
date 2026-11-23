import { model, Schema, Types } from 'mongoose';

export interface IAttachment {
  issue: Types.ObjectId;
  project: Types.ObjectId;
  uploader: Types.ObjectId;
  // Sanitised display name; never used as a filesystem path
  fileName: string;
  // Server-generated key in the storage provider
  storageKey: string;
  mimeType: string;
  extension: string;
  size: number;
  createdAt?: Date;
  expireAt?: Date;
}

const attachmentSchema = new Schema<IAttachment>(
  {
    issue: {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true,
    },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    uploader: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    fileName: { type: String, required: true, maxlength: 200 },
    storageKey: { type: String, required: true, unique: true },
    mimeType: { type: String, required: true },
    extension: { type: String, required: true },
    size: { type: Number, required: true, min: 1 },
    expireAt: { type: Date, expires: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const Attachment = model<IAttachment>('Attachment', attachmentSchema);

export default Attachment;
