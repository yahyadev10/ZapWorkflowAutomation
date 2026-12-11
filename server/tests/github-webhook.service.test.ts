import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TokenEncryptionService } from '../src/modules/auth/token-encryption.service.js';
import { discordMessageService } from '../src/modules/discord/discord-message.service.js';
import { gitHubCommentService } from '../src/modules/github/github-comment.service.js';
import { slackMessageService } from '../src/modules/slack/slack-message.service.js';
import { processGitHubWebhook } from '../src/modules/webhooks/github-webhook.service.js';
import { GitHubWebhookPayload } from '../src/modules/webhooks/github-webhook.validation.js';
import { UserDocument, UserModel } from '../src/models/user.model.js';
import { WebhookEventModel } from '../src/models/webhook-event.model.js';
import { ZapDocument, ZapModel } from '../src/models/zap.model.js';

const deliveryId = 'delivery-1';
const userId = new Types.ObjectId();

function createPayload(): GitHubWebhookPayload {
  return {
    action: 'opened',
    repository: { full_name: 'yahyadev10/ZapWorkflowAutomation' },
    pull_request: {
      number: 42,
      html_url: 'https://github.com/yahyadev10/ZapWorkflowAutomation/pull/42',
    },
  };
}

function createZap(): ZapDocument {
  return {
    _id: new Types.ObjectId(),
    userId,
    name: 'Test Zap',
    status: 'active',
    trigger: {
      app: 'github',
      event: 'pull_request.opened',
      config: { repository: 'yahyadev10/ZapWorkflowAutomation' },
    },
    action: {
      app: 'github',
      event: 'pull_request.create_comment',
      config: { commentTemplate: 'Thanks for this PR!' },
    },
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as ZapDocument;
}

const discordWebhookUrl =
  'https://discord.com/api/webhooks/123456789012345678/test-webhook-token';

function createDiscordZap(): ZapDocument {
  const encryptionService = new TokenEncryptionService(process.env.TOKEN_ENCRYPTION_KEY ?? '');

  return {
    ...createZap(),
    action: {
      app: 'discord',
      event: 'discord.post_message',
      config: {
        commentTemplate: 'Exact Discord message for PR #42',
        webhookUrlEncrypted: encryptionService.encrypt(discordWebhookUrl),
      },
    },
  } as unknown as ZapDocument;
}

const slackWebhookUrl = 'https://hooks.slack.com/services/T00000000/B00000000/test-webhook-token';

function createSlackZap(): ZapDocument {
  const encryptionService = new TokenEncryptionService(process.env.TOKEN_ENCRYPTION_KEY ?? '');

  return {
    ...createZap(),
    action: {
      app: 'slack',
      event: 'slack.post_message',
      config: {
        commentTemplate: 'Exact Slack message for PR #42',
        webhookUrlEncrypted: encryptionService.encrypt(slackWebhookUrl),
      },
    },
  } as unknown as ZapDocument;
}

function createOwner(): UserDocument {
  const encryptionService = new TokenEncryptionService(process.env.TOKEN_ENCRYPTION_KEY ?? '');

  return {
    _id: userId,
    githubId: 'github-user',
    username: 'octocat',
    accessTokenEncrypted: encryptionService.encrypt('test-github-token'),
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as UserDocument;
}

function mockReservation(): void {
  vi.spyOn(WebhookEventModel, 'create').mockResolvedValue({} as never);
  vi.spyOn(WebhookEventModel, 'updateOne').mockReturnValue({
    exec: vi.fn().mockResolvedValue({ acknowledged: true }),
  } as never);
}

function mockOwner(owner: UserDocument): void {
  const exec = vi.fn().mockResolvedValue(owner);
  const select = vi.fn().mockReturnValue({ exec });
  vi.spyOn(UserModel, 'findById').mockReturnValue({ select } as never);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GitHub webhook processing', () => {
  it('ignores an event that is not pull_request.opened', async () => {
    mockReservation();
    const find = vi.spyOn(ZapModel, 'find');
    const payload = { ...createPayload(), action: 'closed' };

    const result = await processGitHubWebhook({
      deliveryId,
      eventType: 'pull_request',
      payload,
    });

    expect(result).toEqual({ status: 'ignored' });
    expect(WebhookEventModel.updateOne).toHaveBeenCalledWith(
      { deliveryId },
      { $set: { status: 'ignored' } },
    );
    expect(find).not.toHaveBeenCalled();
  });

  it('does not process the same delivery twice', async () => {
    const duplicateError = Object.assign(new Error('Duplicate key'), { code: 11000 });
    vi.spyOn(WebhookEventModel, 'create').mockRejectedValue(duplicateError);
    const updateOne = vi.spyOn(WebhookEventModel, 'updateOne');
    const comment = vi.spyOn(gitHubCommentService, 'createPullRequestComment');
    const discordMessage = vi.spyOn(discordMessageService, 'postMessage');
    const slackMessage = vi.spyOn(slackMessageService, 'postMessage');

    const result = await processGitHubWebhook({
      deliveryId,
      eventType: 'pull_request',
      payload: createPayload(),
    });

    expect(result).toEqual({ status: 'duplicate' });
    expect(updateOne).not.toHaveBeenCalled();
    expect(comment).not.toHaveBeenCalled();
    expect(discordMessage).not.toHaveBeenCalled();
    expect(slackMessage).not.toHaveBeenCalled();
  });

  it('ignores a delivery when no active Zap matches the repository', async () => {
    mockReservation();
    const exec = vi.fn().mockResolvedValue([]);
    vi.spyOn(ZapModel, 'find').mockReturnValue({ exec } as never);

    const result = await processGitHubWebhook({
      deliveryId,
      eventType: 'pull_request',
      payload: createPayload(),
    });

    expect(result).toEqual({ status: 'ignored' });
    expect(ZapModel.find).toHaveBeenCalledWith({
      status: 'active',
      'trigger.app': 'github',
      'trigger.event': 'pull_request.opened',
      'trigger.config.repository': 'yahyadev10/ZapWorkflowAutomation',
    });
  });

  it('decrypts the owner token and comments on the same pull request', async () => {
    mockReservation();
    vi.spyOn(ZapModel, 'find').mockReturnValue({
      exec: vi.fn().mockResolvedValue([createZap()]),
    } as never);
    mockOwner(createOwner());
    const comment = vi
      .spyOn(gitHubCommentService, 'createPullRequestComment')
      .mockResolvedValue(undefined);

    const result = await processGitHubWebhook({
      deliveryId,
      eventType: 'pull_request',
      payload: createPayload(),
    });

    expect(result).toEqual({ status: 'processed', commentsCreated: 1 });
    expect(comment).toHaveBeenCalledWith({
      accessToken: 'test-github-token',
      owner: 'yahyadev10',
      repository: 'ZapWorkflowAutomation',
      issueNumber: 42,
      body: 'Thanks for this PR!',
    });
    expect(WebhookEventModel.updateOne).toHaveBeenCalledWith(
      { deliveryId },
      { $set: { status: 'processed' } },
    );
  });

  it('decrypts and sends the exact Discord message without a GitHub owner-token lookup', async () => {
    mockReservation();
    const discordZap = createDiscordZap();
    vi.spyOn(ZapModel, 'find').mockReturnValue({
      exec: vi.fn().mockResolvedValue([discordZap]),
    } as never);
    mockOwner(createOwner());
    const discordMessage = vi
      .spyOn(discordMessageService, 'postMessage')
      .mockResolvedValue(undefined);
    const githubComment = vi.spyOn(gitHubCommentService, 'createPullRequestComment');

    const result = await processGitHubWebhook({
      deliveryId,
      eventType: 'pull_request',
      payload: createPayload(),
    });

    expect(result).toEqual({ status: 'processed', commentsCreated: 1 });
    expect(discordMessage).toHaveBeenCalledWith({
      webhookUrl: discordWebhookUrl,
      content: 'Exact Discord message for PR #42',
    });
    expect(UserModel.findById).not.toHaveBeenCalled();
    expect(githubComment).not.toHaveBeenCalled();
    expect(WebhookEventModel.updateOne).toHaveBeenCalledWith(
      { deliveryId },
      { $set: { status: 'processed' } },
    );
  });

  it('decrypts and sends the exact Slack message without a GitHub owner-token lookup', async () => {
    mockReservation();
    const slackZap = createSlackZap();
    vi.spyOn(ZapModel, 'find').mockReturnValue({
      exec: vi.fn().mockResolvedValue([slackZap]),
    } as never);
    mockOwner(createOwner());
    const slackMessage = vi.spyOn(slackMessageService, 'postMessage').mockResolvedValue(undefined);
    const discordMessage = vi.spyOn(discordMessageService, 'postMessage');
    const githubComment = vi.spyOn(gitHubCommentService, 'createPullRequestComment');

    const result = await processGitHubWebhook({
      deliveryId,
      eventType: 'pull_request',
      payload: createPayload(),
    });

    expect(result).toEqual({ status: 'processed', commentsCreated: 1 });
    expect(slackMessage).toHaveBeenCalledWith({
      webhookUrl: slackWebhookUrl,
      content: 'Exact Slack message for PR #42',
    });
    expect(UserModel.findById).not.toHaveBeenCalled();
    expect(discordMessage).not.toHaveBeenCalled();
    expect(githubComment).not.toHaveBeenCalled();
    expect(WebhookEventModel.updateOne).toHaveBeenCalledWith(
      { deliveryId },
      { $set: { status: 'processed' } },
    );
  });

  it('marks the delivery as failed when GitHub comment creation fails', async () => {
    mockReservation();
    vi.spyOn(ZapModel, 'find').mockReturnValue({
      exec: vi.fn().mockResolvedValue([createZap()]),
    } as never);
    mockOwner(createOwner());
    const error = Object.assign(new Error('Not found'), { name: 'HttpError', status: 404 });
    vi.spyOn(gitHubCommentService, 'createPullRequestComment').mockRejectedValue(error);

    await expect(
      processGitHubWebhook({
        deliveryId,
        eventType: 'pull_request',
        payload: createPayload(),
      }),
    ).rejects.toMatchObject({
      statusCode: 502,
      message: 'GitHub webhook processing failed',
    });
    expect(WebhookEventModel.updateOne).toHaveBeenCalledWith(
      { deliveryId },
      { $set: { status: 'failed' } },
    );
  });
});
