import express from 'express';
import session from 'express-session';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorHandler } from '../src/middleware/error-handler.js';
import { TokenEncryptionService } from '../src/modules/auth/token-encryption.service.js';
import { githubRouter } from '../src/modules/github/github.routes.js';
import { gitHubStatusService } from '../src/modules/github/github-status.service.js';
import { UserDocument, UserModel } from '../src/models/user.model.js';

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
  app.use('/api/github', githubRouter);
  app.use(errorHandler);

  return app;
}

function createOwner(userId: Types.ObjectId, withToken = true): UserDocument {
  const encryptionService = new TokenEncryptionService(process.env.TOKEN_ENCRYPTION_KEY ?? '');

  return {
    _id: userId,
    githubId: 'github-user',
    username: 'octocat',
    accessTokenEncrypted: withToken ? encryptionService.encrypt('test-github-token') : '',
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as UserDocument;
}

function mockOwnerLookup(owner: UserDocument): void {
  vi.spyOn(UserModel, 'findById').mockImplementation((identifier) => {
    const matches = String(identifier) === String(owner._id);
    const exec = vi.fn().mockResolvedValue(matches ? owner : null);
    const select = vi.fn().mockReturnValue({ exec });
    return { exec, select } as never;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GitHub status route', () => {
  it('requires authentication', async () => {
    await request(createSessionApp(new Types.ObjectId().toString()))
      .get('/api/github/status')
      .expect(401);
  });

  it('returns connected without exposing token data', async () => {
    const userId = new Types.ObjectId();
    mockOwnerLookup(createOwner(userId));
    const checkConnection = vi.spyOn(gitHubStatusService, 'checkConnection').mockResolvedValue('connected');
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent.get('/api/github/status').expect(200);

    expect(checkConnection).toHaveBeenCalledWith('test-github-token');
    expect(response.body).toEqual({ status: 'connected' });
    expect(response.body).not.toHaveProperty('accessTokenEncrypted');
  });

  it('returns token_expired for an invalid GitHub token', async () => {
    const userId = new Types.ObjectId();
    mockOwnerLookup(createOwner(userId));
    vi.spyOn(gitHubStatusService, 'checkConnection').mockResolvedValue('token_expired');
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent.get('/api/github/status').expect(200);

    expect(response.body).toEqual({ status: 'token_expired' });
  });

  it('returns not_configured when the owner has no token', async () => {
    const userId = new Types.ObjectId();
    mockOwnerLookup(createOwner(userId, false));
    const checkConnection = vi.spyOn(gitHubStatusService, 'checkConnection');
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent.get('/api/github/status').expect(200);

    expect(response.body).toEqual({ status: 'not_configured' });
    expect(checkConnection).not.toHaveBeenCalled();
  });
});
