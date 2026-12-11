import { Octokit } from 'octokit';
import { describe, expect, it, vi } from 'vitest';

import { GitHubStatusService } from '../src/modules/github/github-status.service.js';

describe('GitHubStatusService', () => {
  it('returns connected when GitHub accepts the token', async () => {
    const request = vi.fn().mockResolvedValue({ data: { id: 1 } });
    const factory = vi.fn(() => ({ request }) as unknown as Octokit);
    const service = new GitHubStatusService(factory);

    await expect(service.checkConnection('test-token')).resolves.toBe('connected');
    expect(factory).toHaveBeenCalledWith('test-token');
    expect(request).toHaveBeenCalledWith('GET /user', {
      request: { signal: expect.any(AbortSignal) },
    });
  });

  it('returns token_expired when GitHub responds with 401', async () => {
    const request = vi.fn().mockRejectedValue({ status: 401 });
    const service = new GitHubStatusService(() => ({ request }) as unknown as Octokit);

    await expect(service.checkConnection('expired-token')).resolves.toBe('token_expired');
  });

  it('sanitizes other GitHub failures', async () => {
    const request = vi.fn().mockRejectedValue({ status: 500 });
    const service = new GitHubStatusService(() => ({ request }) as unknown as Octokit);

    await expect(service.checkConnection('test-token')).rejects.toMatchObject({
      statusCode: 502,
      message: 'Unable to verify the GitHub connection',
    });
  });
});
