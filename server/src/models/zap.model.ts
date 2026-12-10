import { HydratedDocument, Schema, Types, model } from 'mongoose';

export type ZapStatus = 'active' | 'inactive';

export interface ZapTrigger {
  app: 'github';
  event: 'pull_request.opened';
  config: {
    repository: string;
  };
}

export interface ZapAction {
  app: 'github';
  event: 'pull_request.create_comment';
  config: {
    commentTemplate: string;
  };
}

export interface Zap {
  userId: Types.ObjectId;
  name: string;
  status: ZapStatus;
  trigger: ZapTrigger;
  action: ZapAction;
  createdAt: Date;
  updatedAt: Date;
}

export type ZapDocument = HydratedDocument<Zap>;
export type ZapRecord = Zap & { _id: unknown };

export interface ZapResponse {
  id: string;
  name: string;
  status: ZapStatus;
  trigger: ZapTrigger;
  action: ZapAction;
  createdAt: string;
  updatedAt: string;
}

const triggerConfigSchema = new Schema(
  {
    repository: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const actionConfigSchema = new Schema(
  {
    commentTemplate: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const triggerSchema = new Schema<ZapTrigger>(
  {
    app: { type: String, required: true, enum: ['github'] },
    event: { type: String, required: true, enum: ['pull_request.opened'] },
    config: { type: triggerConfigSchema, required: true },
  },
  { _id: false },
);

const actionSchema = new Schema<ZapAction>(
  {
    app: { type: String, required: true, enum: ['github'] },
    event: { type: String, required: true, enum: ['pull_request.create_comment'] },
    config: { type: actionConfigSchema, required: true },
  },
  { _id: false },
);

const zapSchema = new Schema<Zap>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    status: { type: String, required: true, enum: ['active', 'inactive'] },
    trigger: { type: triggerSchema, required: true },
    action: { type: actionSchema, required: true },
  },
  { timestamps: true },
);

export const ZapModel = model<Zap>('Zap', zapSchema);

export function toZapResponse(zap: ZapDocument | ZapRecord): ZapResponse {
  return {
    id: String(zap._id),
    name: zap.name,
    status: zap.status,
    trigger: {
      app: zap.trigger.app,
      event: zap.trigger.event,
      config: { repository: zap.trigger.config.repository },
    },
    action: {
      app: zap.action.app,
      event: zap.action.event,
      config: { commentTemplate: zap.action.config.commentTemplate },
    },
    createdAt: zap.createdAt.toISOString(),
    updatedAt: zap.updatedAt.toISOString(),
  };
}
