import { Router } from 'express';

import { env } from '../../config/env.js';
import { AppError } from '../../middleware/error-handler.js';
import { isValidGitHubSignature } from './github-signature.service.js';
import { processGitHubWebhook } from './github-webhook.service.js';
import { githubWebhookPayloadSchema } from './github-webhook.validation.js';

export const githubWebhookRouter = Router();

githubWebhookRouter.post('/', async (request, response) => {
  const rawBody = request.body;

  if (!Buffer.isBuffer(rawBody)) {
    throw new AppError(400, 'Raw JSON body required');
  }

  const signature = request.get('X-Hub-Signature-256');

  if (!isValidGitHubSignature(rawBody, signature, env.githubWebhookSecret)) {
    throw new AppError(401, 'Invalid webhook signature');
  }

  const deliveryId = request.get('X-GitHub-Delivery');
  const eventType = request.get('X-GitHub-Event');

  if (!deliveryId || !eventType) {
    throw new AppError(400, 'Missing GitHub webhook headers');
  }

  let jsonBody: unknown;

  try {
    jsonBody = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError(400, 'Invalid JSON payload');
  }

  const payload = githubWebhookPayloadSchema.safeParse(jsonBody);

  if (!payload.success) {
    throw new AppError(400, 'Invalid webhook payload');
  }

  const result = await processGitHubWebhook({
    deliveryId,
    eventType,
    payload: payload.data,
  });

  response.json(result);
});
