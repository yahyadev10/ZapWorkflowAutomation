import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ZapDocument, ZapModel } from '../src/models/zap.model.js';
import {
  deleteUserZap,
  getUserZap,
  listUserZaps,
  updateUserZap,
} from '../src/modules/zaps/zap.service.js';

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

  it('deletes a Zap using both its identifier and the session userId', async () => {
    const exec = vi.fn().mockResolvedValue(createTestZap());
    const findOneAndDelete = vi
      .spyOn(ZapModel, 'findOneAndDelete')
      .mockReturnValue({ exec } as never);

    await deleteUserZap(userId, zapId);

    expect(findOneAndDelete).toHaveBeenCalledWith({ _id: zapId, userId });
  });
});
