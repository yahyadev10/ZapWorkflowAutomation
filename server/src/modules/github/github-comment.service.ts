import { Octokit } from 'octokit';

interface CreatePullRequestCommentInput {
  accessToken: string;
  owner: string;
  repository: string;
  issueNumber: number;
  body: string;
}

export class GitHubCommentService {
  constructor(
    private readonly octokitFactory: (accessToken: string) => Octokit = (accessToken) =>
      new Octokit({ auth: accessToken }),
  ) {}

  async createPullRequestComment(input: CreatePullRequestCommentInput): Promise<void> {
    const octokit = this.octokitFactory(input.accessToken);

    await octokit.request('POST /repos/{owner}/{repo}/issues/{issue_number}/comments', {
      owner: input.owner,
      repo: input.repository,
      issue_number: input.issueNumber,
      body: input.body,
      request: { signal: AbortSignal.timeout(10_000) },
    });
  }
}

export const gitHubCommentService = new GitHubCommentService();
