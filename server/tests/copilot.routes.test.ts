import express from 'express';
import session from 'express-session';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorHandler } from '../src/middleware/error-handler.js';
import { copilotRouter } from '../src/modules/copilot/copilot.routes.js';
import { CopilotService } from '../src/modules/copilot/copilot.service.js';
import { ZapCreateInput } from '../src/modules/zaps/zap.validation.js';
import { UserDocument, UserModel } from '../src/models/user.model.js';
import { ZapModel } from '../src/models/zap.model.js';

vi.mock('../src/config/session.js', () => ({
  sessionCookieName: 'workflow.sid',
  sessionCookieClearOptions: { httpOnly: true, secure: false, sameSite: 'lax' },
}));

const prompt = 'When a pull request is opened, comment thanks';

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
  app.use('/api/copilot', copilotRouter);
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

function mockAuthenticatedUser(userId: Types.ObjectId): void {
  const user = createUser(userId);

  vi.spyOn(UserModel, 'findById').mockImplementation((identifier) => {
    const matches = String(identifier) === userId.toString();
    return {
      exec: vi.fn().mockResolvedValue(matches ? user : null),
    } as never;
  });
}

function createDraft(): ZapCreateInput {
  return {
    name: 'Thank contributors',
    status: 'inactive',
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
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Copilot routes', () => {
  it('requires authentication', async () => {
    const generateDraft = vi.spyOn(CopilotService.prototype, 'generateDraft');

    const response = await request(createSessionApp(new Types.ObjectId().toString()))
      .post('/api/copilot/zap-draft')
      .send({ prompt })
      .expect(401);

    expect(response.body).toEqual({ error: 'Authentication required' });
    expect(generateDraft).not.toHaveBeenCalled();
  });

  it('rejects a prompt that is too short after trimming', async () => {
    const userId = new Types.ObjectId();
    mockAuthenticatedUser(userId);
    const generateDraft = vi.spyOn(CopilotService.prototype, 'generateDraft');
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent.post('/api/copilot/zap-draft').send({ prompt: 'a   ' }).expect(400);

    expect(response.body.error).toBe('Validation failed');
    expect(generateDraft).not.toHaveBeenCalled();
  });

  it('returns 503 when Groq is not configured', async () => {
    const userId = new Types.ObjectId();
    mockAuthenticatedUser(userId);
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent.post('/api/copilot/zap-draft').send({ prompt }).expect(503);

    expect(response.body).toEqual({ error: 'AI copilot is not configured' });
  });

  it('returns a draft without persisting a Zap', async () => {
    const userId = new Types.ObjectId();
    mockAuthenticatedUser(userId);
    const draft = createDraft();
    vi.spyOn(CopilotService.prototype, 'generateDraft').mockResolvedValue(draft);
    const create = vi.spyOn(ZapModel, 'create');
    const agent = request.agent(createSessionApp(userId.toString()));
    await agent.post('/test/session').expect(200);

    const response = await agent.post('/api/copilot/zap-draft').send({ prompt }).expect(200);

    expect(response.body).toEqual({ draft });
    expect(create).not.toHaveBeenCalled();
  });
});
