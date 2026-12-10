import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ZapDocument, ZapModel } from '../src/models/zap.model.js';
import {
  deleteUserZap,
  getUserZap,
  listUserZaps,
  updateUserZap,
} from '../src/modules/zaps/zap.service.js';
import { ACTIVE_CONFIGURATION_ERROR } from '../src/modules/zaps/zap.validation.js';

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

  it('deletes a Zap using both its identifier and the session userId', async () => {
    const exec = vi.fn().mockResolvedValue(createTestZap());
    const findOneAndDelete = vi
      .spyOn(ZapModel, 'findOneAndDelete')
      .mockReturnValue({ exec } as never);

    await deleteUserZap(userId, zapId);

    expect(findOneAndDelete).toHaveBeenCalledWith({ _id: zapId, userId });
  });
});
