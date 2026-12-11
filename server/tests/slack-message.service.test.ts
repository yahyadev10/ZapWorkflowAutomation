import { afterEach, describe, expect, it, vi } from 'vitest';

import { SlackMessageService } from '../src/modules/slack/slack-message.service.js';

const webhookUrl = 'https://hooks.slack.com/services/T00000000/B00000000/test-webhook-token';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SlackMessageService', () => {
  it('posts exactly the text payload to the webhook with a ten-second timeout', async () => {
    const fetchImplementation = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    const service = new SlackMessageService(fetchImplementation as typeof fetch);

    await expect(
      service.postMessage({ webhookUrl, content: 'A pull request was opened!' }),
    ).resolves.toBeUndefined();

    expect(fetchImplementation).toHaveBeenCalledWith(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'A pull request was opened!' }),
      signal: expect.any(AbortSignal),
    });
    expect(timeoutSpy).toHaveBeenCalledWith(10_000);
  });

  it('rejects an unsuccessful Slack response without exposing the webhook URL', async () => {
    const fetchImplementation = vi.fn().mockResolvedValue(
      new Response(`Slack response body must not be exposed: ${webhookUrl}`, { status: 429 }),
    );
    const service = new SlackMessageService(fetchImplementation as typeof fetch);

    await expect(service.postMessage({ webhookUrl, content: 'Hello' })).rejects.toMatchObject({
      statusCode: 502,
      message: 'Slack message delivery failed',
    });
  });

  it('sanitizes network failures without exposing the webhook URL', async () => {
    const fetchImplementation = vi.fn().mockRejectedValue(new Error(`Failed to fetch ${webhookUrl}`));
    const service = new SlackMessageService(fetchImplementation as typeof fetch);

    await expect(service.postMessage({ webhookUrl, content: 'Hello' })).rejects.toMatchObject({
      statusCode: 502,
      message: 'Slack message delivery failed',
    });
  });
});
