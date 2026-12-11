import { env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import { UserModel } from '../../models/user.model.js';
import { ZapModel } from '../../models/zap.model.js';
import { TokenEncryptionService } from '../auth/token-encryption.service.js';
import { discordMessageService } from '../discord/discord-message.service.js';
import { gitHubCommentService } from '../github/github-comment.service.js';
import { slackMessageService } from '../slack/slack-message.service.js';
import { PLACEHOLDER_REPOSITORY } from '../zaps/zap.validation.js';
import { GitHubWebhookPayload } from './github-webhook.validation.js';
import { markWebhookEventStatus, reserveWebhookEvent } from './webhook-event.service.js';

interface ProcessGitHubWebhookInput {
  deliveryId: string;
  eventType: string;
  payload: GitHubWebhookPayload;
}

interface PullRequestContext {
  repository: string;
  repositoryOwner: string;
  repositoryName: string;
  issueNumber: number;
}

export interface WebhookProcessResult {
  status: 'processed' | 'ignored' | 'duplicate';
  commentsCreated?: number;
}

const tokenEncryptionService = new TokenEncryptionService(env.tokenEncryptionKey);

function getPullRequestContext(payload: GitHubWebhookPayload): PullRequestContext | null {
  const repository = payload.repository?.full_name;
  const issueNumber = payload.pull_request?.number;

  if (!repository || !issueNumber) {
    return null;
  }

  const repositoryParts = repository.split('/');

  if (repositoryParts.length !== 2 || !repositoryParts[0] || !repositoryParts[1]) {
    return null;
  }

  return {
    repository,
    repositoryOwner: repositoryParts[0],
    repositoryName: repositoryParts[1],
    issueNumber,
  };
}

function getSafeErrorDescription(error: unknown): string {
  if (typeof error !== 'object' || error === null) {
    return 'UnknownError';
  }

  const name = 'name' in error && typeof error.name === 'string' ? error.name : 'UnknownError';
  const status = 'status' in error && typeof error.status === 'number' ? error.status : undefined;

  return status ? `${name} (${status})` : name;
}

export async function processGitHubWebhook(
  input: ProcessGitHubWebhookInput,
): Promise<WebhookProcessResult> {
  const { deliveryId, eventType, payload } = input;
  const repository = payload.repository?.full_name ?? 'unknown';
  const reservation = await reserveWebhookEvent({
    deliveryId,
    repository,
    event: eventType,
    action: payload.action,
  });

  if (reservation === 'duplicate') {
    return { status: 'duplicate' };
  }

  try {
    if (eventType !== 'pull_request' || payload.action !== 'opened') {
      await markWebhookEventStatus(deliveryId, 'ignored');
      return { status: 'ignored' };
    }

    const context = getPullRequestContext(payload);

    if (!context) {
      throw new AppError(400, 'Invalid pull request payload');
    }

    const matchingZaps =
      context.repository === PLACEHOLDER_REPOSITORY
        ? []
        : await ZapModel.find({
            status: 'active',
            'trigger.app': 'github',
            'trigger.event': 'pull_request.opened',
            'trigger.config.repository': context.repository,
          }).exec();

    if (matchingZaps.length === 0) {
      await markWebhookEventStatus(deliveryId, 'ignored');
      return { status: 'ignored' };
    }

    let commentsCreated = 0;

    for (const zap of matchingZaps) {
      if (zap.action.app === 'slack') {
        if (!zap.action.config.webhookUrlEncrypted) {
          throw new Error('Zap Slack webhook URL is unavailable');
        }

        const webhookUrl = tokenEncryptionService.decrypt(zap.action.config.webhookUrlEncrypted);

        await slackMessageService.postMessage({
          webhookUrl,
          content: zap.action.config.commentTemplate,
        });
        commentsCreated += 1;
        continue;
      }

      if (zap.action.app === 'discord') {
        if (!zap.action.config.webhookUrlEncrypted) {
          throw new Error('Zap Discord webhook URL is unavailable');
        }

        const webhookUrl = tokenEncryptionService.decrypt(zap.action.config.webhookUrlEncrypted);

        await discordMessageService.postMessage({
          webhookUrl,
          content: zap.action.config.commentTemplate,
        });
        commentsCreated += 1;
        continue;
      }

      const owner = await UserModel.findById(zap.userId)
        .select('+accessTokenEncrypted')
        .exec();

      if (!owner?.accessTokenEncrypted) {
        throw new Error('Zap owner GitHub token is unavailable');
      }

      const accessToken = tokenEncryptionService.decrypt(owner.accessTokenEncrypted);

      await gitHubCommentService.createPullRequestComment({
        accessToken,
        owner: context.repositoryOwner,
        repository: context.repositoryName,
        issueNumber: context.issueNumber,
        body: zap.action.config.commentTemplate,
      });
      commentsCreated += 1;

      console.log(
        `GitHub comment created for delivery ${deliveryId} on ${context.repository}#${context.issueNumber}.`,
      );
    }

    await markWebhookEventStatus(deliveryId, 'processed');
    console.log(`GitHub delivery ${deliveryId} processed with ${commentsCreated} comment(s).`);

    return { status: 'processed', commentsCreated };
  } catch (error) {
    try {
      await markWebhookEventStatus(deliveryId, 'failed');
    } catch {
      console.error(`Unable to record the failure of GitHub delivery ${deliveryId}.`);
    }

    if (error instanceof AppError) {
      throw error;
    }

    console.error(`GitHub delivery ${deliveryId} failed: ${getSafeErrorDescription(error)}.`);
    throw new AppError(502, 'GitHub webhook processing failed');
  }
}
