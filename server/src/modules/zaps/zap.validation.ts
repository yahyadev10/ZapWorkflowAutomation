import { z } from 'zod';

import { ZapAction, ZapTrigger } from '../../models/zap.model.js';

const nameSchema = z.string().trim().min(1, 'Name is required').max(100);
const statusSchema = z.enum(['active', 'inactive']);
const repositorySchema = z
  .string()
  .trim()
  .min(1, 'Repository is required')
  .max(100)
  .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, 'Repository must use the owner/repository format');
const githubCommentTemplateSchema = z
  .string()
  .trim()
  .min(1, 'Comment template is required')
  .max(10000);
const discordCommentTemplateSchema = z
  .string()
  .trim()
  .min(1, 'Comment template is required')
  .max(2000);
const slackCommentTemplateSchema = z
  .string()
  .trim()
  .min(1, 'Comment template is required')
  .max(2000);

const DISCORD_WEBHOOK_HOSTS = new Set([
  'discord.com',
  'www.discord.com',
  'canary.discord.com',
  'ptb.discord.com',
  'discordapp.com',
  'www.discordapp.com',
]);

function isDiscordWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === 'https:' &&
      DISCORD_WEBHOOK_HOSTS.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.search &&
      !url.hash &&
      /^\/api\/webhooks\/[0-9]+\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)
    );
  } catch {
    return false;
  }
}

const discordWebhookUrlSchema = z
  .string()
  .trim()
  .min(1, 'Discord webhook URL is required')
  .max(2048)
  .refine(isDiscordWebhookUrl, {
    message: 'Discord webhook URL must be an official HTTPS Discord webhook URL',
  });
const optionalDiscordWebhookUrlSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  discordWebhookUrlSchema.optional(),
);

function isSlackWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      /^https:\/\/hooks\.slack\.com\//i.test(value) &&
      url.protocol === 'https:' &&
      url.hostname === 'hooks.slack.com' &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.search &&
      !url.hash &&
      /^\/services\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/?$/.test(
        url.pathname,
      )
    );
  } catch {
    return false;
  }
}

const slackWebhookUrlSchema = z
  .string()
  .trim()
  .min(1, 'Slack webhook URL is required')
  .max(2048)
  .refine(isSlackWebhookUrl, {
    message: 'Slack webhook URL must be an official HTTPS Slack webhook URL',
  });
const optionalSlackWebhookUrlSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  slackWebhookUrlSchema.optional(),
);

const triggerSchema = z
  .object({
    app: z.literal('github'),
    event: z.literal('pull_request.opened'),
    config: z.object({ repository: repositorySchema }).strict(),
  })
  .strict();

const githubActionSchema = z
  .object({
    app: z.literal('github'),
    event: z.literal('pull_request.create_comment'),
    config: z.object({ commentTemplate: githubCommentTemplateSchema }).strict(),
  })
  .strict();

function createDiscordActionSchema(webhookUrlRequired: boolean) {
  return z
    .object({
      app: z.literal('discord'),
      event: z.literal('discord.post_message'),
      config: z
        .object({
          commentTemplate: discordCommentTemplateSchema,
          webhookUrl: webhookUrlRequired
            ? discordWebhookUrlSchema
            : optionalDiscordWebhookUrlSchema,
        })
        .strict(),
    })
    .strict();
}

function createSlackActionSchema(webhookUrlRequired: boolean) {
  return z
    .object({
      app: z.literal('slack'),
      event: z.literal('slack.post_message'),
      config: z
        .object({
          commentTemplate: slackCommentTemplateSchema,
          webhookUrl: webhookUrlRequired ? slackWebhookUrlSchema : optionalSlackWebhookUrlSchema,
        })
        .strict(),
    })
    .strict();
}

const actionCreateSchema = z.discriminatedUnion('app', [
  githubActionSchema,
  createDiscordActionSchema(true),
  createSlackActionSchema(true),
]);
const actionPatchSchema = z.discriminatedUnion('app', [
  githubActionSchema,
  createDiscordActionSchema(false),
  createSlackActionSchema(false),
]);

export const PLACEHOLDER_REPOSITORY = 'owner/repository';
export const ACTIVE_CONFIGURATION_ERROR =
  'Configure a real GitHub repository before activating the Zap';

const defaultTrigger: ZapTrigger = {
  app: 'github',
  event: 'pull_request.opened',
  config: { repository: PLACEHOLDER_REPOSITORY },
};

const defaultAction: ZapAction = {
  app: 'github',
  event: 'pull_request.create_comment',
  config: { commentTemplate: 'Thanks for opening this PR!' },
};

export const zapCreateSchema = z
  .object({
    name: nameSchema,
    status: statusSchema.default('inactive'),
    trigger: triggerSchema.default(defaultTrigger),
    action: actionCreateSchema.default(defaultAction),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.status === 'active' &&
      value.trigger.config.repository === PLACEHOLDER_REPOSITORY
    ) {
      context.addIssue({
        code: 'custom',
        path: ['trigger', 'config', 'repository'],
        message: ACTIVE_CONFIGURATION_ERROR,
      });
    }
  });

export const zapPatchSchema = z
  .object({
    name: nameSchema.optional(),
    status: statusSchema.optional(),
    trigger: triggerSchema.optional(),
    action: actionPatchSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

export type ZapCreateInput = z.infer<typeof zapCreateSchema>;
export type ZapPatchInput = z.infer<typeof zapPatchSchema>;
