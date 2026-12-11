import { HydratedDocument, Schema, Types, model } from 'mongoose';

export type ZapStatus = 'active' | 'inactive';

export interface ZapTrigger {
  app: 'github';
  event: 'pull_request.opened';
  config: {
    repository: string;
  };
}

export interface GitHubZapAction {
  app: 'github';
  event: 'pull_request.create_comment';
  config: {
    commentTemplate: string;
  };
}

export interface DiscordZapAction {
  app: 'discord';
  event: 'discord.post_message';
  config: {
    commentTemplate: string;
    webhookUrlEncrypted: string;
  };
}

export interface SlackZapAction {
  app: 'slack';
  event: 'slack.post_message';
  config: {
    commentTemplate: string;
    webhookUrlEncrypted: string;
  };
}

export type ZapAction = GitHubZapAction | DiscordZapAction | SlackZapAction;

export type ZapActionResponse =
  | GitHubZapAction
  | {
      app: 'discord';
      event: 'discord.post_message';
      config: {
        commentTemplate: string;
        hasWebhookUrl: boolean;
      };
    }
  | {
      app: 'slack';
      event: 'slack.post_message';
      config: {
        commentTemplate: string;
        hasWebhookUrl: boolean;
      };
    };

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
  action: ZapActionResponse;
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
    webhookUrlEncrypted: { type: String },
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
    app: { type: String, required: true, enum: ['github', 'discord', 'slack'] },
    event: {
      type: String,
      required: true,
      enum: ['pull_request.create_comment', 'discord.post_message', 'slack.post_message'],
    },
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
    action:
      zap.action.app === 'discord'
        ? {
            app: 'discord',
            event: 'discord.post_message',
            config: {
              commentTemplate: zap.action.config.commentTemplate,
              hasWebhookUrl: Boolean(zap.action.config.webhookUrlEncrypted),
            },
          }
        : zap.action.app === 'slack'
          ? {
              app: 'slack',
              event: 'slack.post_message',
              config: {
                commentTemplate: zap.action.config.commentTemplate,
                hasWebhookUrl: Boolean(zap.action.config.webhookUrlEncrypted),
              },
            }
          : {
              app: 'github',
              event: 'pull_request.create_comment',
              config: { commentTemplate: zap.action.config.commentTemplate },
            },
    createdAt: zap.createdAt.toISOString(),
    updatedAt: zap.updatedAt.toISOString(),
  };
}
