import { describe, expect, it } from 'vitest';

import { zapCreateSchema, zapPatchSchema } from '../src/modules/zaps/zap.validation.js';

const slackWebhookUrl = 'https://hooks.slack.com/services/T00000000/B00000000/test-webhook-token';

describe('Zap validation', () => {
  it('applies safe defaults when only a name is provided', () => {
    const result = zapCreateSchema.parse({ name: 'My Zap' });

    expect(result.status).toBe('inactive');
    expect(result.trigger).toEqual({
      app: 'github',
      event: 'pull_request.opened',
      config: { repository: 'owner/repository' },
    });
    expect(result.action).toEqual({
      app: 'github',
      event: 'pull_request.create_comment',
      config: { commentTemplate: 'Thanks for opening this PR!' },
    });
  });

  it('rejects a userId supplied by the client', () => {
    const result = zapCreateSchema.safeParse({ name: 'My Zap', userId: 'another-user' });

    expect(result.success).toBe(false);
  });

  it('rejects an invalid repository format', () => {
    const result = zapCreateSchema.safeParse({
      name: 'My Zap',
      trigger: {
        app: 'github',
        event: 'pull_request.opened',
        config: { repository: 'invalid-repository' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('rejects an empty comment template', () => {
    const result = zapCreateSchema.safeParse({
      name: 'My Zap',
      action: {
        app: 'github',
        event: 'pull_request.create_comment',
        config: { commentTemplate: '   ' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('rejects an empty patch', () => {
    expect(zapPatchSchema.safeParse({}).success).toBe(false);
  });

  it('accepts a name and status patch', () => {
    const result = zapPatchSchema.parse({ name: 'Updated Zap', status: 'active' });

    expect(result).toEqual({ name: 'Updated Zap', status: 'active' });
  });

  it('rejects activation with the placeholder repository', () => {
    const result = zapCreateSchema.safeParse({ name: 'My Zap', status: 'active' });

    expect(result.success).toBe(false);
  });

  it('rejects an unavailable trigger application', () => {
    const result = zapCreateSchema.safeParse({
      name: 'My Zap',
      trigger: {
        app: 'slack',
        event: 'pull_request.opened',
        config: { repository: 'owner/repository' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('accepts an active Zap with a real repository and comment', () => {
    const result = zapCreateSchema.parse({
      name: 'My Zap',
      status: 'active',
      trigger: {
        app: 'github',
        event: 'pull_request.opened',
        config: { repository: 'yahyadev10/ZapWorkflowAutomation' },
      },
      action: {
        app: 'github',
        event: 'pull_request.create_comment',
        config: { commentTemplate: 'Thanks for your contribution!' },
      },
    });

    expect(result.status).toBe('active');
    expect(result.trigger.config.repository).toBe('yahyadev10/ZapWorkflowAutomation');
  });

  it('accepts official HTTPS Discord webhook URLs', () => {
    for (const hostname of ['discord.com', 'discordapp.com']) {
      const result = zapCreateSchema.safeParse({
        name: 'Discord Zap',
        action: {
          app: 'discord',
          event: 'discord.post_message',
          config: {
            commentTemplate: 'A pull request was opened!',
            webhookUrl: `https://${hostname}/api/webhooks/123456789012345678/test-webhook-token`,
          },
        },
      });

      expect(result.success).toBe(true);
    }
  });

  it.each([
    'http://discord.com/api/webhooks/123456789012345678/test-webhook-token',
    'https://discord.com.evil.example/api/webhooks/123456789012345678/test-webhook-token',
    'https://discord.com/not-webhooks/123456789012345678/test-webhook-token',
    `https://discord.com/api/webhooks/123456789012345678/${'a'.repeat(2048)}`,
  ])('rejects an unsafe Discord webhook URL: %s', (webhookUrl) => {
    const result = zapCreateSchema.safeParse({
      name: 'Discord Zap',
      action: {
        app: 'discord',
        event: 'discord.post_message',
        config: { commentTemplate: 'Hello', webhookUrl },
      },
    });

    expect(result.success).toBe(false);
  });

  it('requires a webhook URL when creating a Discord action', () => {
    const result = zapCreateSchema.safeParse({
      name: 'Discord Zap',
      action: {
        app: 'discord',
        event: 'discord.post_message',
        config: { commentTemplate: 'Hello' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('enforces Discord and GitHub comment limits independently', () => {
    const discordAction = {
      app: 'discord',
      event: 'discord.post_message',
      config: {
        commentTemplate: 'a'.repeat(2001),
        webhookUrl: 'https://discord.com/api/webhooks/123456789012345678/test-webhook-token',
      },
    };
    const githubAction = {
      app: 'github',
      event: 'pull_request.create_comment',
      config: { commentTemplate: 'a'.repeat(10000) },
    };

    expect(zapCreateSchema.safeParse({ name: 'Discord Zap', action: discordAction }).success).toBe(
      false,
    );
    expect(zapCreateSchema.safeParse({ name: 'GitHub Zap', action: githubAction }).success).toBe(
      true,
    );
  });

  it('treats a blank Discord webhook URL as omitted during a patch', () => {
    for (const webhookUrl of ['', '   ']) {
      const result = zapPatchSchema.parse({
        action: {
          app: 'discord',
          event: 'discord.post_message',
          config: { commentTemplate: 'Updated Discord message', webhookUrl },
        },
      });

      if (result.action?.app !== 'discord') {
        throw new Error('Expected a Discord action');
      }

      expect(result.action.config.webhookUrl).toBeUndefined();
    }
  });

  it('allows a Discord update to omit the webhook URL', () => {
    const result = zapPatchSchema.safeParse({
      action: {
        app: 'discord',
        event: 'discord.post_message',
        config: { commentTemplate: 'Updated message' },
      },
    });

    expect(result.success).toBe(true);
  });

  it('accepts an official HTTPS Slack Incoming Webhook URL', () => {
    const result = zapCreateSchema.safeParse({
      name: 'Slack Zap',
      action: {
        app: 'slack',
        event: 'slack.post_message',
        config: { commentTemplate: 'A pull request was opened!', webhookUrl: slackWebhookUrl },
      },
    });

    expect(result.success).toBe(true);
  });

  it.each([
    'http://hooks.slack.com/services/T00000000/B00000000/test-webhook-token',
    'https://hooks.slack.com.evil.example/services/T00000000/B00000000/test-webhook-token',
    'https://user:password@hooks.slack.com/services/T00000000/B00000000/test-webhook-token',
    'https://hooks.slack.com:443/services/T00000000/B00000000/test-webhook-token',
    'https://hooks.slack.com:8443/services/T00000000/B00000000/test-webhook-token',
    `${slackWebhookUrl}?token=secret`,
    `${slackWebhookUrl}#secret`,
    'https://hooks.slack.com/not-services/T00000000/B00000000/test-webhook-token',
    'https://hooks.slack.com/services/T00000000/B00000000/test-webhook-token/extra',
    `https://hooks.slack.com/services/T00000000/B00000000/${'a'.repeat(2048)}`,
  ])('rejects an unsafe Slack webhook URL: %s', (webhookUrl) => {
    const result = zapCreateSchema.safeParse({
      name: 'Slack Zap',
      action: {
        app: 'slack',
        event: 'slack.post_message',
        config: { commentTemplate: 'Hello', webhookUrl },
      },
    });

    expect(result.success).toBe(false);
  });

  it('requires a webhook URL when creating a Slack action', () => {
    const result = zapCreateSchema.safeParse({
      name: 'Slack Zap',
      action: {
        app: 'slack',
        event: 'slack.post_message',
        config: { commentTemplate: 'Hello' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('enforces the 2000-character Slack comment limit', () => {
    const createSlackInput = (commentTemplate: string) => ({
      name: 'Slack Zap',
      action: {
        app: 'slack',
        event: 'slack.post_message',
        config: { commentTemplate, webhookUrl: slackWebhookUrl },
      },
    });

    expect(zapCreateSchema.safeParse(createSlackInput('a'.repeat(2000))).success).toBe(true);
    expect(zapCreateSchema.safeParse(createSlackInput('a'.repeat(2001))).success).toBe(false);
  });

  it('treats an omitted or blank Slack webhook URL as omitted during a patch', () => {
    for (const webhookUrl of [undefined, '', '   ']) {
      const result = zapPatchSchema.parse({
        action: {
          app: 'slack',
          event: 'slack.post_message',
          config: { commentTemplate: 'Updated Slack message', webhookUrl },
        },
      });

      if (result.action?.app !== 'slack') {
        throw new Error('Expected a Slack action');
      }

      expect(result.action.config.webhookUrl).toBeUndefined();
    }
  });
});
