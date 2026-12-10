import express from 'express';
import session from 'express-session';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorHandler } from '../src/middleware/error-handler.js';
import { authRouter } from '../src/modules/auth/auth.routes.js';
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
  app.use('/api/auth', authRouter);
  app.use(errorHandler);

  return app;
}

function createUser(userId: Types.ObjectId): UserDocument {
  return {
    _id: userId,
    githubId: 'github-user',
    username: 'octocat',
    avatarUrl: 'https://avatars.githubusercontent.com/u/1',
    accessTokenEncrypted: 'encrypted-token-data',
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as UserDocument;
}

function mockUserLookup(user: UserDocument | null): void {
  vi.spyOn(UserModel, 'findById').mockReturnValue({
    exec: vi.fn().mockResolvedValue(user),
  } as never);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Authentication routes', () => {
  it('returns 401 for /me without a session', async () => {
    const findById = vi.spyOn(UserModel, 'findById');

    const response = await request(createSessionApp(new Types.ObjectId().toString()))
      .get('/api/auth/me')
      .expect(401);

    expect(response.body).toEqual({ error: 'Authentication required' });
    expect(findById).not.toHaveBeenCalled();
  });

  it('returns only public user fields for an authenticated session', async () => {
    const userId = new Types.ObjectId();
    const user = createUser(userId);
    mockUserLookup(user);
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent.get('/api/auth/me').expect(200);

    expect(response.body).toEqual({
      id: userId.toString(),
      githubId: 'github-user',
      username: 'octocat',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1',
    });
    expect(response.body).not.toHaveProperty('accessTokenEncrypted');
  });

  it('destroys the session on logout', async () => {
    const userId = new Types.ObjectId();
    mockUserLookup(createUser(userId));
    const app = createSessionApp(userId.toString());
    const agent = request.agent(app);
    const signInResponse = await agent.post('/test/session').expect(200);
    const sessionCookie = signInResponse.headers['set-cookie']?.[0]?.split(';')[0];

    if (!sessionCookie) {
      throw new Error('Expected a session cookie after signing in');
    }

    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Cookie', sessionCookie).expect(401);
  });

  it('rejects an invalid OAuth state and redirects to login', async () => {
    const response = await request(createSessionApp(new Types.ObjectId().toString()))
      .get('/api/auth/github/callback?code=fake&state=wrong')
      .expect(302);

    expect(response.headers.location).toBe('http://localhost:4200/login?error=oauth_failed');
  });
});
