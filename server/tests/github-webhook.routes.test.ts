import { createHmac } from 'node:crypto';

import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { processGitHubWebhookMock } = vi.hoisted(() => ({
  processGitHubWebhookMock: vi.fn(),
}));

vi.mock('../src/modules/webhooks/github-webhook.service.js', () => ({
  processGitHubWebhook: processGitHubWebhookMock,
}));

vi.mock('../src/config/session.js', () => ({
  sessionCookieName: 'workflow.sid',
  sessionCookieClearOptions: { httpOnly: true, secure: false, sameSite: 'lax' },
  sessionMiddleware: (_request: unknown, _response: unknown, next: () => void) => next(),
}));

import { app } from '../src/app.js';

const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET ?? '';

function sign(body: Buffer): string {
  return `sha256=${createHmac('sha256', webhookSecret).update(body).digest('hex')}`;
}

function postWebhook(body: Buffer) {
  return request(app)
    .post('/api/webhooks/github')
    .set('Content-Type', 'application/json')
    .set('X-GitHub-Delivery', 'delivery-http-1')
    .set('X-GitHub-Event', 'pull_request');
}

beforeEach(() => {
  processGitHubWebhookMock.mockReset();
  processGitHubWebhookMock.mockResolvedValue({ status: 'ignored' });
});

describe('GitHub webhook HTTP route', () => {
  it('accepts a valid signature over whitespace-sensitive raw JSON', async () => {
    const body = Buffer.from(
      '{\n  "action": "closed",\n  "repository": { "full_name": "owner/repository" }\n}',
    );

    const response = await postWebhook(body)
      .set('X-Hub-Signature-256', sign(body))
      .send(body.toString('utf8'));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ignored' });
    expect(processGitHubWebhookMock).toHaveBeenCalledWith({
      deliveryId: 'delivery-http-1',
      eventType: 'pull_request',
      payload: expect.objectContaining({ action: 'closed' }),
    });
  });

  it('rejects an invalid signature before processing the delivery', async () => {
    const body = Buffer.from('{"action":"opened"}');

    const response = await postWebhook(body)
      .set('X-Hub-Signature-256', `sha256=${'0'.repeat(64)}`)
      .send(body.toString('utf8'));

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Invalid webhook signature' });
    expect(processGitHubWebhookMock).not.toHaveBeenCalled();
  });

  it('rejects malformed signed JSON', async () => {
    const body = Buffer.from('{bad');

    const response = await postWebhook(body)
      .set('X-Hub-Signature-256', sign(body))
      .send(body.toString('utf8'));

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Invalid JSON payload' });
    expect(processGitHubWebhookMock).not.toHaveBeenCalled();
  });

  it('returns 413 for a body larger than the configured limit', async () => {
    const body = Buffer.alloc(1024 * 1024 + 1, 65);

    const response = await postWebhook(body)
      .set('X-Hub-Signature-256', sign(body))
      .send(body.toString('utf8'));

    expect(response.status).toBe(413);
    expect(response.body).toEqual({ error: 'Payload too large' });
    expect(processGitHubWebhookMock).not.toHaveBeenCalled();
  });
});
