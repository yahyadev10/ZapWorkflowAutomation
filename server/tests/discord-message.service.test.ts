import { describe, expect, it, vi } from 'vitest';

import { DiscordMessageService } from '../src/modules/discord/discord-message.service.js';

const webhookUrl = 'https://discord.com/api/webhooks/123456789012345678/test-webhook-token';

describe('DiscordMessageService', () => {
  it('posts the exact content to the webhook with a ten-second timeout', async () => {
    const fetchImplementation = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const service = new DiscordMessageService(fetchImplementation as typeof fetch);

    await service.postMessage({ webhookUrl, content: 'A pull request was opened!' });

    expect(fetchImplementation).toHaveBeenCalledWith(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'A pull request was opened!' }),
      signal: expect.any(AbortSignal),
    });
  });

  it('rejects an unsuccessful Discord response without exposing the webhook URL', async () => {
    const fetchImplementation = vi.fn().mockResolvedValue(
      new Response('Discord response body must not be exposed', { status: 429 }),
    );
    const service = new DiscordMessageService(fetchImplementation as typeof fetch);

    await expect(service.postMessage({ webhookUrl, content: 'Hello' })).rejects.toMatchObject({
      statusCode: 502,
      message: 'Discord message delivery failed',
    });
  });

  it('sanitizes network failures', async () => {
    const fetchImplementation = vi.fn().mockRejectedValue(new Error(`Failed to fetch ${webhookUrl}`));
    const service = new DiscordMessageService(fetchImplementation as typeof fetch);

    await expect(service.postMessage({ webhookUrl, content: 'Hello' })).rejects.toMatchObject({
      statusCode: 502,
      message: 'Discord message delivery failed',
    });
  });
});
