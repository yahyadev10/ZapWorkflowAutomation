import express from 'express';
import session from 'express-session';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorHandler } from '../src/middleware/error-handler.js';
import { zapRouter } from '../src/modules/zaps/zap.routes.js';
import { UserDocument, UserModel } from '../src/models/user.model.js';
import { ZapDocument, ZapModel } from '../src/models/zap.model.js';

vi.mock('../src/config/session.js', () => ({
  sessionCookieName: 'workflow.sid',
  sessionCookieClearOptions: { httpOnly: true, secure: false, sameSite: 'lax' },
}));

function createSessionApp(userId: string) {
  const app = express();

  app.use(express.json());
  app.use(
    session({
      name: 'workflow.sid',
      secret: 'test-only-session-secret-with-at-least-32-characters',
      resave: false,
      saveUninitialized: false,
      cookie: { secure: false },
    }),
  );
  app.post('/test/session', (request, response) => {
    request.session.userId = userId;
    response.sendStatus(200);
  });
  app.use('/api/zaps', zapRouter);
  app.use(errorHandler);

  return app;
}

function createUser(userId: Types.ObjectId): UserDocument {
  return {
    _id: userId,
    githubId: 'github-user',
    username: 'octocat',
    accessTokenEncrypted: 'encrypted-token-data',
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as UserDocument;
}

function createZap(userId: Types.ObjectId): ZapDocument {
  const timestamp = new Date('2026-01-01T00:00:00.000Z');

  return {
    _id: new Types.ObjectId(),
    userId,
    name: 'Owned Zap',
    status: 'inactive',
    trigger: {
      app: 'github',
      event: 'pull_request.opened',
      config: { repository: 'yahyadev10/zap-webhook-demo' },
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

function mockAuthenticatedUser(userId: Types.ObjectId): void {
  const user = createUser(userId);

  vi.spyOn(UserModel, 'findById').mockImplementation((identifier) => {
    const matches = String(identifier) === userId.toString();
    return {
      exec: vi.fn().mockResolvedValue(matches ? user : null),
    } as never;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Zap routes ownership', () => {
  it('lists Zaps using the userId from the session', async () => {
    const userId = new Types.ObjectId();
    mockAuthenticatedUser(userId);
    const exec = vi.fn().mockResolvedValue([]);
    const sort = vi.fn().mockReturnValue({ exec });
    const find = vi.spyOn(ZapModel, 'find').mockReturnValue({ sort } as never);
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    await agent.get('/api/zaps').expect(200).expect([]);

    expect(find).toHaveBeenCalledWith({ userId: userId.toString() });
  });

  it('returns 404 when reading another user\'s Zap', async () => {
    const userId = new Types.ObjectId();
    const foreignZapId = new Types.ObjectId().toString();
    mockAuthenticatedUser(userId);
    const exec = vi.fn().mockResolvedValue(null);
    const findOne = vi.spyOn(ZapModel, 'findOne').mockReturnValue({ exec } as never);
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    await agent.get(`/api/zaps/${foreignZapId}`).expect(404);

    expect(findOne).toHaveBeenCalledWith({ _id: foreignZapId, userId: userId.toString() });
  });

  it('returns 404 when updating another user\'s Zap', async () => {
    const userId = new Types.ObjectId();
    const foreignZapId = new Types.ObjectId().toString();
    mockAuthenticatedUser(userId);
    const exec = vi.fn().mockResolvedValue(null);
    const findOneAndUpdate = vi
      .spyOn(ZapModel, 'findOneAndUpdate')
      .mockReturnValue({ exec } as never);
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    await agent.patch(`/api/zaps/${foreignZapId}`).send({ name: 'Updated' }).expect(404);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: foreignZapId, userId: userId.toString() },
      { $set: { name: 'Updated' } },
      { new: true, runValidators: true },
    );
  });

  it('returns 404 when deleting another user\'s Zap', async () => {
    const userId = new Types.ObjectId();
    const foreignZapId = new Types.ObjectId().toString();
    mockAuthenticatedUser(userId);
    const exec = vi.fn().mockResolvedValue(null);
    const findOneAndDelete = vi
      .spyOn(ZapModel, 'findOneAndDelete')
      .mockReturnValue({ exec } as never);
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    await agent.delete(`/api/zaps/${foreignZapId}`).expect(404);

    expect(findOneAndDelete).toHaveBeenCalledWith({
      _id: foreignZapId,
      userId: userId.toString(),
    });
  });

  it('assigns the session userId when creating a Zap', async () => {
    const userId = new Types.ObjectId();
    mockAuthenticatedUser(userId);
    const create = vi.spyOn(ZapModel, 'create').mockResolvedValue(createZap(userId) as never);
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent
      .post('/api/zaps')
      .send({ name: 'Created Zap', status: 'inactive' })
      .expect(201);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: userId.toString() }),
    );
    expect(response.body).not.toHaveProperty('userId');
  });

  it('rejects a userId supplied in the request body', async () => {
    const userId = new Types.ObjectId();
    mockAuthenticatedUser(userId);
    const create = vi.spyOn(ZapModel, 'create');
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent
      .post('/api/zaps')
      .send({ name: 'Invalid ownership', userId: new Types.ObjectId().toString() })
      .expect(400);

    expect(response.body.error).toBe('Validation failed');
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects creating a Discord action without a webhook URL', async () => {
    const userId = new Types.ObjectId();
    mockAuthenticatedUser(userId);
    const create = vi.spyOn(ZapModel, 'create');
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent
      .post('/api/zaps')
      .send({
        name: 'Discord Zap',
        action: {
          app: 'discord',
          event: 'discord.post_message',
          config: { commentTemplate: 'Hello from Discord' },
        },
      })
      .expect(400);

    expect(response.body.error).toBe('Validation failed');
    expect(response.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'action.config.webhookUrl' }),
      ]),
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('returns 401 and clears the session when the user no longer exists', async () => {
    const userId = new Types.ObjectId();
    vi.spyOn(UserModel, 'findById').mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    } as never);
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent.get('/api/zaps').expect(401);

    expect(response.body).toEqual({ error: 'Authentication required' });
    expect(response.headers['set-cookie']?.[0]).toContain('workflow.sid=;');
  });
});
