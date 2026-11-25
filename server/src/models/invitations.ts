import { model, Schema, Types } from 'mongoose';

import { IUser } from './users';

export type InvitationState = 'pending' | 'accepted' | 'revoked';

export interface IInvitation {
  org: Types.ObjectId;
  email: string;
  firstName: string;
  lastName: string;
  role: NonNullable<IUser['role']>;
  position?: string;
  // Projects the person joins when they accept
  projects: Types.ObjectId[];
  invitedBy: Types.ObjectId;
  // SHA-256 hash of the emailed token; the raw token is never stored
  tokenHash: string;
  expiresAt: Date;
  // "expired" is derived from expiresAt while the state is still pending
  state: InvitationState;
  lastSentAt: Date;
  sendCount: number;
  acceptedAt?: Date;
  acceptedUser?: Types.ObjectId;
  revokedAt?: Date;
  revokedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const invitationSchema = new Schema<IInvitation>(
  {
    org: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    role: {
      type: String,
      required: true,
      enum: ['admin', 'project manager', 'member'],
    },
    position: { type: String, trim: true },
    projects: [{ type: Schema.Types.ObjectId, ref: 'Project' }],
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    state: {
      type: String,
      required: true,
      enum: ['pending', 'accepted', 'revoked'],
      default: 'pending',
    },
    lastSentAt: { type: Date, required: true },
    sendCount: { type: Number, default: 1 },
    acceptedAt: { type: Date },
    acceptedUser: { type: Schema.Types.ObjectId, ref: 'User' },
    revokedAt: { type: Date },
    revokedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

invitationSchema.index({ org: 1, state: 1, createdAt: -1 });
// At most one pending invitation per email address in an organisation
invitationSchema.index(
  { org: 1, email: 1 },
  { unique: true, partialFilterExpression: { state: 'pending' } }
);

const Invitation = model<IInvitation>('Invitation', invitationSchema);

export default Invitation;
