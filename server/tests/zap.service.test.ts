import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ZapDocument, ZapModel } from '../src/models/zap.model.js';
import { TokenEncryptionService } from '../src/modules/auth/token-encryption.service.js';
import {
  createUserZap,
  deleteUserZap,
  getUserZap,
  listUserZaps,
  DISCORD_WEBHOOK_URL_REQUIRED,
  SLACK_WEBHOOK_URL_REQUIRED,
  updateUserZap,
} from '../src/modules/zaps/zap.service.js';
import {
  ACTIVE_CONFIGURATION_ERROR,
  zapCreateSchema,
  zapPatchSchema,
} from '../src/modules/zaps/zap.validation.js';

const userId = new Types.ObjectId().toString();
const zapId = new Types.ObjectId().toString();

function createTestZap(): ZapDocument {
  const timestamp = new Date('2026-01-01T00:00:00.000Z');

  return {
    _id: zapId,
    userId: new Types.ObjectId(userId),
    name: 'Test Zap',
    status: 'inactive',
    trigger: {
      app: 'github',
      event: 'pull_request.opened',
      config: { repository: 'owner/repository' },
    },
    action: {
      app: 'github',
      event: 'pull_request.create_comment',
      config: { commentTemplate: 'Thanks!' },
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  } as unknown as ZapDocument;
}

const discordWebhookUrl =
  'https://discord.com/api/webhooks/123456789012345678/test-webhook-token';

function createDiscordTestZap(webhookUrlEncrypted?: string): ZapDocument {
  const encryptionService = new TokenEncryptionService(process.env.TOKEN_ENCRYPTION_KEY ?? '');

  return {
    ...createTestZap(),
    action: {
      app: 'discord',
      event: 'discord.post_message',
      config: {
        commentTemplate: 'Discord message',
        webhookUrlEncrypted:
          webhookUrlEncrypted ?? encryptionService.encrypt(discordWebhookUrl),
      },
    },
  } as unknown as ZapDocument;
}

const slackWebhookUrl = 'https://hooks.slack.com/services/T00000000/B00000000/test-webhook-token';

function createSlackTestZap(webhookUrlEncrypted?: string): ZapDocument {
  const encryptionService = new TokenEncryptionService(process.env.TOKEN_ENCRYPTION_KEY ?? '');

  return {
    ...createTestZap(),
    action: {
      app: 'slack',
      event: 'slack.post_message',
      config: {
        commentTemplate: 'Slack message',
        webhookUrlEncrypted: webhookUrlEncrypted ?? encryptionService.encrypt(slackWebhookUrl),
      },
    },
  } as unknown as ZapDocument;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Zap ownership queries', () => {
  it('lists only Zaps belonging to the authenticated user', async () => {
    const exec = vi.fn().mockResolvedValue([createTestZap()]);
    const sort = vi.fn().mockReturnValue({ exec });
    const find = vi.spyOn(ZapModel, 'find').mockReturnValue({ sort } as never);

    const result = await listUserZaps(userId);

    expect(find).toHaveBeenCalledWith({ userId });
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(result).toHaveLength(1);
  });

  it('reads a Zap using both its identifier and the session userId', async () => {
    const exec = vi.fn().mockResolvedValue(createTestZap());
    const findOne = vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec } as never);

    await getUserZap(userId, zapId);

    expect(findOne).toHaveBeenCalledWith({ _id: zapId, userId });
  });

  it('returns 404 when no Zap matches both ownership conditions', async () => {
    const exec = vi.fn().mockResolvedValue(null);
    vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec } as never);

    await expect(getUserZap(userId, zapId)).rejects.toMatchObject({
      statusCode: 404,
      message: 'Zap not found',
    });
  });

  it('updates a Zap using both its identifier and the session userId', async () => {
    const exec = vi.fn().mockResolvedValue(createTestZap());
    const findOneAndUpdate = vi
      .spyOn(ZapModel, 'findOneAndUpdate')
      .mockReturnValue({ exec } as never);
    const input = { name: 'Updated Zap' };

    await updateUserZap(userId, zapId, input);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: zapId, userId },
      { $set: input },
      { new: true, runValidators: true },
    );
  });

  it('rejects activation while the placeholder repository is configured', async () => {
    const exec = vi.fn().mockResolvedValue(createTestZap());
    const findOne = vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec } as never);
    const findOneAndUpdate = vi.spyOn(ZapModel, 'findOneAndUpdate');

    await expect(updateUserZap(userId, zapId, { status: 'active' })).rejects.toMatchObject({
      statusCode: 400,
      message: ACTIVE_CONFIGURATION_ERROR,
    });
    expect(findOne).toHaveBeenCalledWith({ _id: zapId, userId });
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('allows activation with a real GitHub repository', async () => {
    const currentZap = createTestZap();
    currentZap.trigger.config.repository = 'yahyadev10/ZapWorkflowAutomation';
    const findOneExec = vi.fn().mockResolvedValue(currentZap);
    vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec: findOneExec } as never);

    const updatedZap = { ...currentZap, status: 'active' } as unknown as ZapDocument;
    const updateExec = vi.fn().mockResolvedValue(updatedZap);
    vi.spyOn(ZapModel, 'findOneAndUpdate').mockReturnValue({ exec: updateExec } as never);

    const result = await updateUserZap(userId, zapId, { status: 'active' });

    expect(result.status).toBe('active');
    expect(findOneExec).toHaveBeenCalled();
    expect(updateExec).toHaveBeenCalled();
  });

  it('rejects an update when the configuration changes concurrently', async () => {
    const currentZap = createTestZap();
    currentZap.trigger.config.repository = 'yahyadev10/ZapWorkflowAutomation';
    const concurrentlyUpdatedZap = { ...currentZap, status: 'active' } as unknown as ZapDocument;
    const findOneExec = vi
      .fn()
      .mockResolvedValueOnce(currentZap)
      .mockResolvedValueOnce(concurrentlyUpdatedZap);
    vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec: findOneExec } as never);

    const updateExec = vi.fn().mockResolvedValue(null);
    const findOneAndUpdate = vi
      .spyOn(ZapModel, 'findOneAndUpdate')
      .mockReturnValue({ exec: updateExec } as never);

    await expect(updateUserZap(userId, zapId, { status: 'active' })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: zapId,
        userId,
        status: 'inactive',
        'trigger.config.repository': 'yahyadev10/ZapWorkflowAutomation',
      },
      { $set: { status: 'active' } },
      { new: true, runValidators: true },
    );
  });

  it('encrypts a Discord webhook URL and never includes either URL field in the response', async () => {
    const create = vi
      .spyOn(ZapModel, 'create')
      .mockResolvedValue(createDiscordTestZap() as never);
    const input = zapCreateSchema.parse({
      name: 'Discord Zap',
      action: {
        app: 'discord',
        event: 'discord.post_message',
        config: { commentTemplate: 'Exact Discord content', webhookUrl: discordWebhookUrl },
      },
    });

    const result = await createUserZap(userId, input);
    const persistedInput = create.mock.calls[0]?.[0] as unknown as {
      action: { config: { webhookUrlEncrypted: string; webhookUrl?: string } };
    };
    const encryptionService = new TokenEncryptionService(process.env.TOKEN_ENCRYPTION_KEY ?? '');

    expect(persistedInput.action.config.webhookUrl).toBeUndefined();
    expect(persistedInput.action.config.webhookUrlEncrypted).not.toBe(discordWebhookUrl);
    expect(
      encryptionService.decrypt(persistedInput.action.config.webhookUrlEncrypted),
    ).toBe(discordWebhookUrl);
    expect(result.action).toEqual({
      app: 'discord',
      event: 'discord.post_message',
      config: { commentTemplate: 'Discord message', hasWebhookUrl: true },
    });
    expect(JSON.stringify(result)).not.toContain(discordWebhookUrl);
    expect(result.action.config).not.toHaveProperty('webhookUrl');
    expect(result.action.config).not.toHaveProperty('webhookUrlEncrypted');
  });

  it('preserves the existing encrypted Discord secret when an update omits the URL', async () => {
    const currentZap = createDiscordTestZap();
    const findOneExec = vi.fn().mockResolvedValue(currentZap);
    vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec: findOneExec } as never);
    const updateExec = vi.fn().mockResolvedValue(currentZap);
    const findOneAndUpdate = vi
      .spyOn(ZapModel, 'findOneAndUpdate')
      .mockReturnValue({ exec: updateExec } as never);
    const input = zapPatchSchema.parse({
      action: {
        app: 'discord',
        event: 'discord.post_message',
        config: { commentTemplate: 'Updated Discord message' },
      },
    });

    await updateUserZap(userId, zapId, input);

    expect(currentZap.action.app).toBe('discord');
    if (currentZap.action.app !== 'discord') {
      throw new Error('Expected a Discord Zap');
    }
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: zapId,
        userId,
        'action.app': 'discord',
        'action.config.webhookUrlEncrypted': currentZap.action.config.webhookUrlEncrypted,
      },
      {
        $set: {
          action: {
            app: 'discord',
            event: 'discord.post_message',
            config: {
              commentTemplate: 'Updated Discord message',
              webhookUrlEncrypted: currentZap.action.config.webhookUrlEncrypted,
            },
          },
        },
      },
      { new: true, runValidators: true },
    );
  });

  it('rejects switching a GitHub action to Discord without a webhook URL', async () => {
    vi.spyOn(ZapModel, 'findOne').mockReturnValue({
      exec: vi.fn().mockResolvedValue(createTestZap()),
    } as never);
    const findOneAndUpdate = vi.spyOn(ZapModel, 'findOneAndUpdate');
    const input = zapPatchSchema.parse({
      action: {
        app: 'discord',
        event: 'discord.post_message',
        config: { commentTemplate: 'Discord message' },
      },
    });

    await expect(updateUserZap(userId, zapId, input)).rejects.toMatchObject({
      statusCode: 400,
      message: DISCORD_WEBHOOK_URL_REQUIRED,
    });
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('encrypts a Slack webhook URL and never includes plaintext or encrypted URL data in the response', async () => {
    const create = vi.spyOn(ZapModel, 'create').mockResolvedValue(createSlackTestZap() as never);
    const input = zapCreateSchema.parse({
      name: 'Slack Zap',
      action: {
        app: 'slack',
        event: 'slack.post_message',
        config: { commentTemplate: 'Exact Slack content', webhookUrl: slackWebhookUrl },
      },
    });

    const result = await createUserZap(userId, input);
    const persistedInput = create.mock.calls[0]?.[0] as unknown as {
      action: { config: { webhookUrlEncrypted: string; webhookUrl?: string } };
    };
    const encryptionService = new TokenEncryptionService(process.env.TOKEN_ENCRYPTION_KEY ?? '');

    expect(persistedInput.action.config.webhookUrl).toBeUndefined();
    expect(persistedInput.action.config.webhookUrlEncrypted).not.toBe(slackWebhookUrl);
    expect(encryptionService.decrypt(persistedInput.action.config.webhookUrlEncrypted)).toBe(
      slackWebhookUrl,
    );
    expect(result.action).toEqual({
      app: 'slack',
      event: 'slack.post_message',
      config: { commentTemplate: 'Slack message', hasWebhookUrl: true },
    });
    expect(JSON.stringify(result)).not.toContain(slackWebhookUrl);
    expect(JSON.stringify(result)).not.toContain(persistedInput.action.config.webhookUrlEncrypted);
    expect(result.action.config).not.toHaveProperty('webhookUrl');
    expect(result.action.config).not.toHaveProperty('webhookUrlEncrypted');
  });

  it.each([undefined, '', '   '])(
    'preserves the existing encrypted Slack secret when an update has URL value %s',
    async (webhookUrl) => {
      const currentZap = createSlackTestZap();
      const findOneExec = vi.fn().mockResolvedValue(currentZap);
      vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec: findOneExec } as never);
      const updateExec = vi.fn().mockResolvedValue(currentZap);
      const findOneAndUpdate = vi
        .spyOn(ZapModel, 'findOneAndUpdate')
        .mockReturnValue({ exec: updateExec } as never);
      const input = zapPatchSchema.parse({
        action: {
          app: 'slack',
          event: 'slack.post_message',
          config: { commentTemplate: 'Updated Slack message', webhookUrl },
        },
      });

      await updateUserZap(userId, zapId, input);

      if (currentZap.action.app !== 'slack') {
        throw new Error('Expected a Slack Zap');
      }
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: zapId,
        userId,
        'action.app': 'slack',
        'action.config.webhookUrlEncrypted': currentZap.action.config.webhookUrlEncrypted,
      },
        {
          $set: {
            action: {
              app: 'slack',
              event: 'slack.post_message',
              config: {
                commentTemplate: 'Updated Slack message',
                webhookUrlEncrypted: currentZap.action.config.webhookUrlEncrypted,
              },
            },
          },
        },
        { new: true, runValidators: true },
      );
    },
  );

  it.each(['github', 'discord'] as const)(
    'rejects switching a %s action to Slack without a webhook URL',
    async (currentApp) => {
      const currentZap = currentApp === 'github' ? createTestZap() : createDiscordTestZap();
      vi.spyOn(ZapModel, 'findOne').mockReturnValue({
        exec: vi.fn().mockResolvedValue(currentZap),
      } as never);
      const findOneAndUpdate = vi.spyOn(ZapModel, 'findOneAndUpdate');
      const input = zapPatchSchema.parse({
        action: {
          app: 'slack',
          event: 'slack.post_message',
          config: { commentTemplate: 'Slack message' },
        },
      });

      await expect(updateUserZap(userId, zapId, input)).rejects.toMatchObject({
        statusCode: 400,
        message: SLACK_WEBHOOK_URL_REQUIRED,
      });
      expect(findOneAndUpdate).not.toHaveBeenCalled();
    },
  );

  it('rejects switching a Slack action to Discord without a webhook URL', async () => {
    vi.spyOn(ZapModel, 'findOne').mockReturnValue({
      exec: vi.fn().mockResolvedValue(createSlackTestZap()),
    } as never);
    const findOneAndUpdate = vi.spyOn(ZapModel, 'findOneAndUpdate');
    const input = zapPatchSchema.parse({
      action: {
        app: 'discord',
        event: 'discord.post_message',
        config: { commentTemplate: 'Discord message' },
      },
    });

    await expect(updateUserZap(userId, zapId, input)).rejects.toMatchObject({
      statusCode: 400,
      message: DISCORD_WEBHOOK_URL_REQUIRED,
    });
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('returns 409 when a preserved Slack secret changes before the update', async () => {
    const currentZap = createSlackTestZap();
    const rotatedZap = {
      ...currentZap,
      action: {
        ...currentZap.action,
        config: {
          ...currentZap.action.config,
          webhookUrlEncrypted: 'rotated-secret',
        },
      },
    } as unknown as ZapDocument;
    const findOneExec = vi
      .fn()
      .mockResolvedValueOnce(currentZap)
      .mockResolvedValueOnce(rotatedZap);
    vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec: findOneExec } as never);
    const findOneAndUpdate = vi.spyOn(ZapModel, 'findOneAndUpdate').mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    } as never);
    const input = zapPatchSchema.parse({
      action: {
        app: 'slack',
        event: 'slack.post_message',
        config: { commentTemplate: 'Updated Slack message' },
      },
    });

    await expect(updateUserZap(userId, zapId, input)).rejects.toMatchObject({
      statusCode: 409,
    });
    if (currentZap.action.app !== 'slack') {
      throw new Error('Expected a Slack Zap');
    }
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: zapId,
        userId,
        'action.app': 'slack',
        'action.config.webhookUrlEncrypted': currentZap.action.config.webhookUrlEncrypted,
      },
      expect.any(Object),
      { new: true, runValidators: true },
    );
  });

  it('deletes a Zap using both its identifier and the session userId', async () => {
    const exec = vi.fn().mockResolvedValue(createTestZap());
    const findOneAndDelete = vi
      .spyOn(ZapModel, 'findOneAndDelete')
      .mockReturnValue({ exec } as never);

    await deleteUserZap(userId, zapId);

    expect(findOneAndDelete).toHaveBeenCalledWith({ _id: zapId, userId });
  });
});
