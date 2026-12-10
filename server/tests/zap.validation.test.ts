import { describe, expect, it } from 'vitest';

import { zapCreateSchema, zapPatchSchema } from '../src/modules/zaps/zap.validation.js';

describe('Zap validation', () => {
  it('applies safe defaults when only a name is provided', () => {
    const result = zapCreateSchema.parse({ name: 'My Zap' });

    expect(result.status).toBe('inactive');
    expect(result.trigger).toEqual({
      app: 'github',
      event: 'pull_request.opened',
      config: { repository: 'owner/repository' },
    });
    expect(result.action).toEqual({
      app: 'github',
      event: 'pull_request.create_comment',
      config: { commentTemplate: 'Thanks for opening this PR!' },
    });
  });

  it('rejects a userId supplied by the client', () => {
    const result = zapCreateSchema.safeParse({ name: 'My Zap', userId: 'another-user' });

    expect(result.success).toBe(false);
  });

  it('rejects an invalid repository format', () => {
    const result = zapCreateSchema.safeParse({
      name: 'My Zap',
      trigger: {
        app: 'github',
        event: 'pull_request.opened',
        config: { repository: 'invalid-repository' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('rejects an empty comment template', () => {
    const result = zapCreateSchema.safeParse({
      name: 'My Zap',
      action: {
        app: 'github',
        event: 'pull_request.create_comment',
        config: { commentTemplate: '   ' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('rejects an empty patch', () => {
    expect(zapPatchSchema.safeParse({}).success).toBe(false);
  });

  it('accepts a name and status patch', () => {
    const result = zapPatchSchema.parse({ name: 'Updated Zap', status: 'active' });

    expect(result).toEqual({ name: 'Updated Zap', status: 'active' });
  });

  it('rejects activation with the placeholder repository', () => {
    const result = zapCreateSchema.safeParse({ name: 'My Zap', status: 'active' });

    expect(result.success).toBe(false);
  });

  it('rejects an unavailable trigger application', () => {
    const result = zapCreateSchema.safeParse({
      name: 'My Zap',
      trigger: {
        app: 'slack',
        event: 'pull_request.opened',
        config: { repository: 'owner/repository' },
      },
    });

    expect(result.success).toBe(false);
  });

  it('accepts an active Zap with a real repository and comment', () => {
    const result = zapCreateSchema.parse({
      name: 'My Zap',
      status: 'active',
      trigger: {
        app: 'github',
        event: 'pull_request.opened',
        config: { repository: 'yahyadev10/ZapWorkflowAutomation' },
      },
      action: {
        app: 'github',
        event: 'pull_request.create_comment',
        config: { commentTemplate: 'Thanks for your contribution!' },
      },
    });

    expect(result.status).toBe('active');
    expect(result.trigger.config.repository).toBe('yahyadev10/ZapWorkflowAutomation');
  });
});
