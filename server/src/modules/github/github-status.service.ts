import { Octokit } from 'octokit';

import { AppError } from '../../middleware/error-handler.js';

export type GitHubConnectionStatus = 'connected' | 'token_expired';

export class GitHubStatusService {
  constructor(
    private readonly octokitFactory: (accessToken: string) => Octokit = (accessToken) =>
      new Octokit({ auth: accessToken }),
  ) {}

  async checkConnection(accessToken: string): Promise<GitHubConnectionStatus> {
    try {
      const octokit = this.octokitFactory(accessToken);
      await octokit.request('GET /user', {
        request: { signal: AbortSignal.timeout(10_000) },
      });

      return 'connected';
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 401
      ) {
        return 'token_expired';
      }

      throw new AppError(502, 'Unable to verify the GitHub connection');
    }
  }
}

export const gitHubStatusService = new GitHubStatusService();
