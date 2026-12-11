import { describe, expect, it, vi } from 'vitest';

import { CopilotService } from '../src/modules/copilot/copilot.service.js';

function createModelPayload(draft: unknown) {
  return {
    choices: [{ message: { content: typeof draft === 'string' ? draft : JSON.stringify(draft) } }],
  };
}

function createResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

const validDraft = {
  name: 'Thank contributors',
  status: 'active',
  trigger: {
    app: 'github',
    event: 'pull_request.opened',
    config: { repository: 'owner/repository' },
  },
  action: {
    app: 'github',
    event: 'pull_request.create_comment',
    config: { commentTemplate: 'Thanks for opening this PR!' },
  },
};

describe('CopilotService', () => {
  it('returns a validated draft and forces inactive status', async () => {
    const fetchMock = vi.fn().mockResolvedValue(createResponse(createModelPayload(validDraft)));
    const service = new CopilotService('test-groq-key', fetchMock);

    const result = await service.generateDraft('When a pull request is opened, comment thanks');

    expect(result.status).toBe('inactive');
    expect(result.name).toBe('Thank contributors');
    expect(result.trigger.config.repository).toBe('yahyadev10/zap-webhook-demo');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.groq.com/openai/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer test-groq-key' }),
        signal: expect.any(AbortSignal),
      }),
    );

    const requestBody = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      model: string;
      response_format: { type: string };
    };
    expect(requestBody.model).toBe('openai/gpt-oss-120b');
    expect(requestBody.response_format.type).toBe('json_object');
  });

  it('preserves a repository explicitly provided in the draft', async () => {
    const customDraft = {
      ...validDraft,
      trigger: {
        ...validDraft.trigger,
        config: { repository: 'octocat/custom-repository' },
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(createResponse(createModelPayload(customDraft)));
    const service = new CopilotService('test-groq-key', fetchMock);

    const result = await service.generateDraft('Use octocat/custom-repository');

    expect(result.trigger.config.repository).toBe('octocat/custom-repository');
  });

  it('rejects a valid Discord action because the copilot is GitHub-only', async () => {
    const discordDraft = {
      ...validDraft,
      action: {
        app: 'discord',
        event: 'discord.post_message',
        config: {
          commentTemplate: 'Thanks!',
          webhookUrl: 'https://discord.com/api/webhooks/123456789012345678/test-webhook-token',
        },
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(createResponse(createModelPayload(discordDraft)));
    const service = new CopilotService('test-groq-key', fetchMock);

    await expect(service.generateDraft('Generate a Discord Zap')).rejects.toMatchObject({
      statusCode: 502,
      message: 'AI returned an invalid draft',
    });
  });

  it('rejects a valid Slack action because the copilot is GitHub-only', async () => {
    const slackDraft = {
      ...validDraft,
      action: {
        app: 'slack',
        event: 'slack.post_message',
        config: {
          commentTemplate: 'Thanks!',
          webhookUrl: 'https://hooks.slack.com/services/T00000000/B00000000/test-webhook-token',
        },
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(createResponse(createModelPayload(slackDraft)));
    const service = new CopilotService('test-groq-key', fetchMock);

    await expect(service.generateDraft('Generate a Slack Zap')).rejects.toMatchObject({
      statusCode: 502,
      message: 'AI returned an invalid draft',
    });
  });

  it('returns 503 without calling Groq when no API key is configured', async () => {
    const fetchMock = vi.fn();
    const service = new CopilotService(null, fetchMock);

    await expect(service.generateDraft('Generate a Zap')).rejects.toMatchObject({
      statusCode: 503,
      message: 'AI copilot is not configured',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON returned by the model', async () => {
    const fetchMock = vi.fn().mockResolvedValue(createResponse(createModelPayload('not-json')));
    const service = new CopilotService('test-groq-key', fetchMock);

    await expect(service.generateDraft('Generate a Zap')).rejects.toMatchObject({
      statusCode: 502,
      message: 'AI returned an invalid draft',
    });
  });

  it('rejects a draft that does not match the Zap schema', async () => {
    const invalidDraft = { ...validDraft, trigger: { app: 'slack' } };
    const fetchMock = vi.fn().mockResolvedValue(createResponse(createModelPayload(invalidDraft)));
    const service = new CopilotService('test-groq-key', fetchMock);

    await expect(service.generateDraft('Generate a Zap')).rejects.toMatchObject({
      statusCode: 502,
      message: 'AI returned an invalid draft',
    });
  });

  it('maps Groq HTTP failures to a sanitized error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(createResponse({}, 401));
    const service = new CopilotService('test-groq-key', fetchMock);

    await expect(service.generateDraft('Generate a Zap')).rejects.toMatchObject({
      statusCode: 502,
      message: 'AI draft generation failed',
    });
  });

  it('maps network failures to a sanitized error', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('Network failed'));
    const service = new CopilotService('test-groq-key', fetchMock);

    await expect(service.generateDraft('Generate a Zap')).rejects.toMatchObject({
      statusCode: 502,
      message: 'AI draft service is unavailable',
    });
  });
});
