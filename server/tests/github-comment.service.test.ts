import { Octokit } from 'octokit';
import { describe, expect, it, vi } from 'vitest';

import { GitHubCommentService } from '../src/modules/github/github-comment.service.js';

describe('GitHubCommentService', () => {
  it('creates an issue comment on the exact pull request received', async () => {
    const request = vi.fn().mockResolvedValue({ data: { id: 1 } });
    const octokitFactory = vi.fn(() => ({ request }) as unknown as Octokit);
    const service = new GitHubCommentService(octokitFactory);

    await service.createPullRequestComment({
      accessToken: 'test-github-token',
      owner: 'yahyadev10',
      repository: 'ZapWorkflowAutomation',
      issueNumber: 42,
      body: 'Thanks for this PR!',
    });

    expect(octokitFactory).toHaveBeenCalledWith('test-github-token');
    expect(request).toHaveBeenCalledWith('POST /repos/{owner}/{repo}/issues/{issue_number}/comments', {
      owner: 'yahyadev10',
      repo: 'ZapWorkflowAutomation',
      issue_number: 42,
      body: 'Thanks for this PR!',
      request: { signal: expect.any(AbortSignal) },
    });
  });
});
